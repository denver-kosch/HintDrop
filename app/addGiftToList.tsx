import { useEffect, useRef, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { Animated, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAddGiftStyles } from '@/styles';
import type { GiftPriority, RootStackParamList } from '@/types';
import apiCall from '@/services/apiCall';
import { getGiftPhoto } from '@/services/giftPhoto';
import { MAX_PRODUCT_LINK_LENGTH, normalizeProductLink } from '@/services/productLink';
import { useAppNavigation } from '@/hooks/appNav';
import { HintGlyph } from '@/hooks/icons';

const PRIORITIES = [
    { value: 'low', label: 'Like' },
    { value: 'medium', label: 'Want' },
    { value: 'high', label: 'NEED' },
] as const;

const MAX_QUANTITY = 2147483647;
const MAX_PRICE = 99999999.99;

const AddGiftPage = () => {
    const { params } = useRoute<RouteProp<RootStackParamList, 'AddGift'>>();
    const listId = params?.listId;
    const editing = params?.editGift;
    const navigation = useAppNavigation();
    const styles = useAddGiftStyles();
    const [giftName, setGiftName] = useState(editing?.name ?? '');
    const [description, setDescription] = useState(editing?.description ?? '');
    const [quantity, setQuantity] = useState(String(editing?.quantity ?? 1));
    const [price, setPrice] = useState(editing?.price == null ? '' : String(editing.price));
    const [url, setUrl] = useState(editing?.url ?? params?.productUrl ?? '');
    const [priority, setPriority] = useState<GiftPriority | null>(editing?.priority ?? null);
    const [image, setImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
    const [currentPhoto, setCurrentPhoto] = useState<string>();
    const [saving, setSaving] = useState(false);
    const [lookingUp, setLookingUp] = useState(false);
    const [lookupNote, setLookupNote] = useState('');
    const lookupRequest = useRef<AbortController | null>(null);
    useEffect(() => () => lookupRequest.current?.abort(), []);
    const [error, setError] = useState('');
    const submitting = useRef(false);
    const [trackWidth, setTrackWidth] = useState(0);
    const segmentWidth = trackWidth / PRIORITIES.length;
    const selectedIndex = PRIORITIES.findIndex(option => option.value === priority);
    const pillX = useRef(new Animated.Value(0)).current;
    const canSubmit = Boolean((listId || editing) && giftName.trim()) && !saving && !lookingUp;

    useEffect(() => {
        if (selectedIndex === -1 || segmentWidth === 0) return;
        const animation = Animated.timing(pillX, { toValue: selectedIndex * segmentWidth, duration: 160, useNativeDriver: Platform.OS !== 'web' });
        animation.start();
        return () => animation.stop();
    }, [pillX, segmentWidth, selectedIndex]);

    useEffect(() => {
        setCurrentPhoto(undefined);
        if (!editing?.has_image) return;
        const controller = new AbortController();
        getGiftPhoto(editing.id, controller.signal)
            .then(uri => { if (!controller.signal.aborted) setCurrentPhoto(uri); })
            .catch(() => { /* The current photo can still be kept or replaced. */ });
        return () => controller.abort();
    }, [editing?.has_image, editing?.id]);

    const pickImage = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, quality: 1 });
            if (!result.canceled) {
                setImage(result.assets[0]);
                setError('');
            }
        } catch {
            setError('Could not open your photos. Try again.');
        }
    };

    const stepQuantity = (amount: number) => {
        const value = Number(quantity) || 1;
        setQuantity(String(Math.min(MAX_QUANTITY, Math.max(1, value + amount))));
    };

    const lookupDetails = async () => {
        if (lookupRequest.current || saving) return;
        const link = normalizeProductLink(url);
        if (!link || !link.startsWith('https://')) {
            setLookupNote('Lookups need a public HTTPS link. You can still enter gift details by hand.');
            return;
        }
        const controller = new AbortController();
        lookupRequest.current = controller;
        setLookingUp(true);
        setLookupNote('');
        try {
            const { details } = await apiCall<{ details: { title?: string; price?: string; amazonBlocked?: boolean } }>('gifts/preview', {
                method: 'POST', body: { url: link }, signal: controller.signal,
            });
            if (controller.signal.aborted) return;
            if (details.amazonBlocked) {
                setLookupNote("Amazon didn't share the product details. Open the link in Amazon to check the name and price, then enter them here.");
                return;
            }
            if (!details.title && !details.price) {
                setLookupNote("This store didn't provide details HintDrop could read. You can still enter them by hand.");
                return;
            }
            const { title, price: foundPrice } = details;
            if (title) setGiftName(current => current.trim() ? current : title);
            if (foundPrice) setPrice(current => current.trim() ? current : foundPrice);
            setLookupNote(details.price
                ? "Review the store's price and details before saving. Existing entries were kept."
                : 'Found a product name, but no clear USD price. You can enter the price yourself.');
        } catch (err) {
            if (!controller.signal.aborted) setLookupNote(err instanceof Error && err.message.startsWith('Too many lookups')
                ? err.message : "Couldn't look up this link. You can still enter the details by hand.");
        } finally {
            if (lookupRequest.current === controller) {
                lookupRequest.current = null;
                if (!controller.signal.aborted) setLookingUp(false);
            }
        }
    };

    const changeLink = (value: string) => {
        lookupRequest.current?.abort();
        lookupRequest.current = null;
        setLookingUp(false);
        setLookupNote('');
        setUrl(value);
    };

    const finish = () => {
        if (params?.returnToList && listId) navigation.replace('ListDetail', { id: listId });
        else navigation.goBack();
    };

    const addImageToForm = (body: FormData) => {
        if (!image) return;
        if (Platform.OS === 'web' && image.file) {
            body.append('image', image.file);
        } else {
            body.append('image', {
                uri: image.uri,
                name: image.fileName || image.uri.split('/').pop() || 'gift-photo',
                type: image.mimeType || 'application/octet-stream',
            } as unknown as Blob);
        }
    };

    const submitGift = async () => {
        if (!canSubmit || submitting.current) return;
        setError('');
        const count = quantity === '' ? 1 : Number(quantity);
        if (!Number.isInteger(count) || count < 1 || count > MAX_QUANTITY) {
            setError('Enter a positive whole-number quantity.');
            return;
        }
        const amount = price === '' ? null : Number(price);
        if (amount !== null && (!/^\d*(?:\.\d{0,2})?$/.test(price) || !Number.isFinite(amount) || amount > MAX_PRICE)) {
            setError('Enter a valid price with up to two decimal places.');
            return;
        }
        const link = normalizeProductLink(url);
        if (url.trim() && !link) {
            setError('Enter a valid product link or leave it blank.');
            return;
        }

        const giftDetails = {
            name: giftName.trim(),
            quantity: count,
            description: description.trim() || null,
            price: amount,
            url: link || null,
            priority,
        };
        submitting.current = true;
        setSaving(true);
        try {
            if (editing) {
                let body: FormData | typeof giftDetails = giftDetails;
                if (image) {
                    body = new FormData();
                    body.append('details', JSON.stringify(giftDetails));
                    addImageToForm(body);
                }
                await apiCall(`gifts/${editing.id}`, { method: 'PATCH', body });
                navigation.goBack();
                return;
            }

            const body = new FormData();
            for (const [field, fieldValue] of Object.entries(giftDetails)) {
                if (fieldValue !== null) body.append(field, String(fieldValue));
            }
            addImageToForm(body);
            await apiCall(`lists/${listId}/gifts`, { body, method: 'POST' });
            finish();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save the gift. Try again.');
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    };

    const renderPriority = () => (
        <View style={styles.field}>
            <Text style={styles.label}>Priority (optional)</Text>
            <View style={styles.segmentTrack} onLayout={({ nativeEvent }) => setTrackWidth(nativeEvent.layout.width)}>
                {selectedIndex >= 0 && segmentWidth > 0 ? (
                    <Animated.View pointerEvents="none" style={[styles.segmentPill, { width: segmentWidth, transform: [{ translateX: pillX }] }]} />
                ) : null}
                {PRIORITIES.map(({ value, label }) => (
                    <Pressable key={value} style={styles.segment} accessibilityRole="button" accessibilityState={{ selected: value === priority }}
                        accessibilityHint={value === priority ? 'Tap again to clear priority' : undefined}
                        disabled={saving} onPress={() => setPriority(current => current === value ? null : value)}>
                        <Text style={value === priority ? styles.selectedPriority : styles.secondaryButtonText}>{label}</Text>
                    </Pressable>
                ))}
            </View>
        </View>
    );

    const photoPreview = image?.uri ?? currentPhoto;
    const placeholderColor = styles.placeholder.color;
    return (
        <SafeAreaView style={styles.safeArea}>
            <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                    <View style={styles.intro}>
                        <View style={styles.formHeading}>
                            <View style={styles.formMark}><HintGlyph name="box" color={styles.formMarkColor.color} size={22} /></View>
                            <Text style={styles.giftFormTitle} accessibilityRole="header">{editing ? 'Edit gift' : 'Add a gift'}</Text>
                        </View>
                        <Text style={styles.hint}>{params?.guided
                            ? 'Type a gift name, or paste a Product link below and tap Look up details. Then tap Add gift.'
                            : editing ? 'Update the details so people know what to look for.' : 'Only a name is required. Add details to make the gift easier to find.'}</Text>
                    </View>
                    <View style={styles.form}>
                        <View style={styles.field}>
                            <Text style={styles.label}>Gift name</Text>
                            <TextInput style={styles.input} accessibilityLabel="Gift name" placeholder="e.g., Noise-cancelling headphones"
                                placeholderTextColor={placeholderColor} maxLength={255} value={giftName} onChangeText={setGiftName} editable={!saving} />
                        </View>
                        <View style={styles.field}>
                            <Text style={styles.label}>Product link (optional)</Text>
                            <TextInput style={styles.input} accessibilityLabel="Product link (optional)" keyboardType="url"
                                autoCapitalize="none" autoCorrect={false} placeholder="https://…" placeholderTextColor={placeholderColor}
                                maxLength={MAX_PRODUCT_LINK_LENGTH} value={url} onChangeText={changeLink} editable={!saving} />
                            {url.trim() ? <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: lookingUp || saving, busy: lookingUp }}
                                disabled={lookingUp || saving} style={[styles.secondaryButton, (lookingUp || saving) && styles.disabled]} onPress={lookupDetails}>
                                <Text style={styles.secondaryButtonText}>{lookingUp ? 'Looking up details…' : 'Look up details'}</Text>
                            </TouchableOpacity> : null}
                            {lookupNote ? <Text style={styles.hint} accessibilityLiveRegion="polite">{lookupNote}</Text> : null}
                        </View>
                        <View style={styles.row}>
                            <View style={[styles.field, styles.quantityField]}>
                                <Text style={styles.label}>Quantity</Text>
                                <View style={styles.stepper}>
                                    <Pressable style={styles.stepButton} accessibilityRole="button" accessibilityLabel="Decrease quantity"
                                        disabled={saving || Number(quantity || 1) <= 1} onPress={() => stepQuantity(-1)}>
                                        <Text style={styles.secondaryButtonText}>−</Text>
                                    </Pressable>
                                    <TextInput style={[styles.input, styles.stepInput]} accessibilityLabel="Quantity" keyboardType="number-pad"
                                        maxLength={10} value={quantity} editable={!saving} onChangeText={text => setQuantity(text.replace(/[^\d]/g, ''))}
                                        onBlur={() => { if (!quantity) setQuantity('1'); }} />
                                    <Pressable style={styles.stepButton} accessibilityRole="button" accessibilityLabel="Increase quantity"
                                        disabled={saving || Number(quantity) >= MAX_QUANTITY} onPress={() => stepQuantity(1)}>
                                        <Text style={styles.secondaryButtonText}>+</Text>
                                    </Pressable>
                                </View>
                            </View>
                            <View style={[styles.field, styles.numberField]}>
                                <Text style={styles.label}>Price (optional)</Text>
                                <TextInput style={styles.input} accessibilityLabel="Price in dollars (optional)" keyboardType="decimal-pad"
                                    placeholder="$0.00" placeholderTextColor={placeholderColor} maxLength={11} value={price} onChangeText={setPrice} editable={!saving} />
                            </View>
                        </View>
                        {renderPriority()}
                        <View style={styles.field}>
                            <Text style={styles.label}>Notes (optional)</Text>
                            <TextInput style={[styles.input, styles.multiline]} accessibilityLabel="Notes (optional)" placeholder="Size, color, or anything else"
                                placeholderTextColor={placeholderColor} multiline value={description} onChangeText={setDescription} editable={!saving} />
                        </View>
                        <View style={styles.field}>
                            <Text style={styles.label}>Photo (optional)</Text>
                            {photoPreview ? <Image source={{ uri: photoPreview }} style={styles.preview} resizeMode="contain"
                                accessibilityLabel={image ? 'Selected gift photo' : 'Current gift photo'} /> : null}
                            <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" disabled={saving} onPress={pickImage}>
                                <Text style={styles.secondaryButtonText}>{image || editing?.has_image ? 'Change photo' : 'Choose photo'}</Text>
                            </TouchableOpacity>
                            {image ? <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" disabled={saving} onPress={() => setImage(null)}>
                                <Text style={styles.secondaryButtonText}>{editing?.has_image ? 'Keep current photo' : 'Remove selected photo'}</Text>
                            </TouchableOpacity> : null}
                        </View>
                        {(!listId && !editing) || error ? <Text style={styles.errorText} accessibilityRole="alert">{error || 'Open a list first to add a gift.'}</Text> : null}
                        <View style={styles.actions}>
                            <TouchableOpacity style={[styles.button, !canSubmit && styles.disabled]} accessibilityRole="button"
                                accessibilityState={{ disabled: !canSubmit, busy: saving }} disabled={!canSubmit} onPress={submitGift}>
                                <Text style={styles.buttonText}>{saving ? (editing ? 'Saving…' : 'Adding…') : (editing ? 'Save changes' : 'Add gift')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" disabled={saving} onPress={finish}>
                                <Text style={styles.secondaryButtonText}>Cancel</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

export default AddGiftPage;
