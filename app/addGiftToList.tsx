import { useEffect, useRef, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { Animated, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAddGiftStyles } from '@/styles';
import type { GiftPriority, RootStackParamList } from '@/types';
import apiCall from '@/services/apiCall';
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
    const [name, setName] = useState(editing?.name ?? '');
    const [description, setDescription] = useState(editing?.description ?? '');
    const [quantity, setQuantity] = useState(String(editing?.quantity ?? 1));
    const [price, setPrice] = useState(editing?.price == null ? '' : String(editing.price));
    const [url, setUrl] = useState(editing?.url ?? '');
    const [priority, setPriority] = useState<GiftPriority | null>(editing?.priority ?? null);
    const [image, setImage] = useState<ImagePicker.ImagePickerAsset | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const submitting = useRef(false);
    const [trackWidth, setTrackWidth] = useState(0);
    const segmentWidth = trackWidth / PRIORITIES.length;
    const selectedIndex = PRIORITIES.findIndex(option => option.value === priority);
    const pillX = useRef(new Animated.Value(0)).current;
    const canSubmit = Boolean((listId || editing) && name.trim()) && !saving;

    useEffect(() => {
        if (selectedIndex === -1 || segmentWidth === 0) return;
        const animation = Animated.timing(pillX, { toValue: selectedIndex * segmentWidth, duration: 160, useNativeDriver: Platform.OS !== 'web' });
        animation.start();
        return () => animation.stop();
    }, [pillX, segmentWidth, selectedIndex]);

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
        let link = url.trim();
        if (link) {
            try {
                const parsed = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(link) ? link : `https://${link}`);
                if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password || parsed.href.length > 2048) throw new Error();
                link = parsed.href;
            } catch {
                setError('Enter a valid product link or leave it blank.');
                return;
            }
        }

        submitting.current = true;
        setSaving(true);
        try {
            if (editing) {
                await apiCall(`gifts/${editing.id}`, {
                    method: 'PATCH',
                    body: { name: name.trim(), quantity: count, description: description.trim() || null, price: amount, url: link || null, priority },
                });
                navigation.goBack();
                return;
            }
            const body = new FormData();
            body.append('name', name.trim());
            body.append('quantity', String(count));
            if (description.trim()) body.append('description', description.trim());
            if (amount !== null) body.append('price', String(amount));
            if (link) body.append('url', link);
            if (priority) body.append('priority', priority);
            if (image) {
                if (Platform.OS === 'web' && image.file) {
                    body.append('image', image.file);
                } else {
                    body.append('image', {
                        uri: image.uri,
                        name: image.fileName || image.uri.split('/').pop() || 'gift-photo',
                        type: image.mimeType || 'application/octet-stream',
                    } as unknown as Blob);
                }
            }
            await apiCall(`lists/${listId}/gifts`, { body, method: 'POST' });
            navigation.goBack();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save the gift. Try again.');
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    };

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
                        <Text style={styles.hint}>{editing ? 'Update the details so people know what to look for.' : 'Only a name is required. Add details to make the gift easier to find.'}</Text>
                    </View>
                    <View style={styles.form}>
                        <View style={styles.field}>
                            <Text style={styles.label}>Gift name</Text>
                            <TextInput style={styles.input} accessibilityLabel="Gift name" placeholder="e.g., Noise-cancelling headphones"
                                placeholderTextColor={placeholderColor} maxLength={255} value={name} onChangeText={setName} editable={!saving} />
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
                        <View style={styles.field}>
                            <Text style={styles.label}>Product link (optional)</Text>
                            <TextInput style={styles.input} accessibilityLabel="Product link (optional)" keyboardType="url"
                                autoCapitalize="none" autoCorrect={false} placeholder="https://…" placeholderTextColor={placeholderColor}
                                maxLength={2048} value={url} onChangeText={setUrl} editable={!saving} />
                        </View>
                        <View style={styles.field}>
                            <Text style={styles.label}>Notes (optional)</Text>
                            <TextInput style={[styles.input, styles.multiline]} accessibilityLabel="Notes (optional)" placeholder="Size, color, or anything else"
                                placeholderTextColor={placeholderColor} multiline value={description} onChangeText={setDescription} editable={!saving} />
                        </View>
                        {!editing ? <View style={styles.field}>
                            <Text style={styles.label}>Photo (optional)</Text>
                            {image ? <Image source={{ uri: image.uri }} style={styles.preview} resizeMode="contain" accessibilityLabel="Selected gift photo" /> : null}
                            <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" disabled={saving} onPress={pickImage}>
                                <Text style={styles.secondaryButtonText}>{image ? 'Replace photo' : 'Choose photo'}</Text>
                            </TouchableOpacity>
                            {image ? <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" disabled={saving} onPress={() => setImage(null)}>
                                <Text style={styles.secondaryButtonText}>Remove photo</Text>
                            </TouchableOpacity> : null}
                        </View> : null}
                        {(!listId && !editing) || error ? <Text style={styles.errorText} accessibilityRole="alert">{error || 'Open a list first to add a gift.'}</Text> : null}
                        <View style={styles.actions}>
                            <TouchableOpacity style={[styles.button, !canSubmit && styles.disabled]} accessibilityRole="button"
                                accessibilityState={{ disabled: !canSubmit, busy: saving }} disabled={!canSubmit} onPress={submitGift}>
                                <Text style={styles.buttonText}>{saving ? (editing ? 'Saving…' : 'Adding…') : (editing ? 'Save changes' : 'Add gift')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.secondaryButton} accessibilityRole="button" disabled={saving} onPress={() => navigation.goBack()}>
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
