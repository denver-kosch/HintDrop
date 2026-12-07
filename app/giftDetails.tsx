import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { CollectionBack, CollectionButton, RowActionsButton, formatGiftPrice, PRIORITY_LABELS } from '@/components/collectionControls';
import { useAppNavigation } from '@/hooks/appNav';
import QuickActionModal from '@/components/modals/quickActionModal';
import { HintGlyph } from '@/hooks/icons';
import ScreenHeading from '@/components/screenHeading';
import apiCall from '@/services/apiCall';
import { getGiftPhoto } from '@/services/giftPhoto';
import { useGiftDetailStyles } from '@/styles';
import type { Gift, ReservationStatus, RootStackParamList } from '@/types';

const GiftDetailsPage = () => {
    const { id, guided } = useRoute<RouteProp<RootStackParamList, 'GiftDetail'>>().params;
    const navigation = useAppNavigation();
    const styles = useGiftDetailStyles();
    const [gift, setGift] = useState<Gift | null>(null);
    const [role, setRole] = useState<string>();
    const [closed, setClosed] = useState(false);
    const [saving, setSaving] = useState<'reservation' | 'purchase' | null>(null);
    const reservationBusy = useRef(false);
    const [reservationQuantity, setReservationQuantity] = useState('1');
    const [editingReservation, setEditingReservation] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [actionError, setActionError] = useState('');
    const [photoUri, setPhotoUri] = useState<string>();
    const [photoStatus, setPhotoStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
    const [giftActionsOpen, setGiftActionsOpen] = useState(false);
    const [retry, setRetry] = useState(0);

    useFocusEffect(useCallback(() => {
        const controller = new AbortController();
        setLoading(true);
        setLoadError('');
        setGift(null);
        setEditingReservation(false);
        setReservationQuantity('1');
        setPhotoUri(undefined);
        setPhotoStatus('loading');
        apiCall<{ gift: Gift; role: string; is_closed?: boolean }>(`gifts/${id}`, { signal: controller.signal })
            .then(result => {
                if (controller.signal.aborted) return;
                setGift(result.gift);
                setRole(result.role);
                setClosed(Boolean(result.is_closed));
                if (result.gift.has_image) {
                    void getGiftPhoto(id, controller.signal)
                        .then(uri => { if (!controller.signal.aborted) setPhotoUri(uri); })
                        .catch(() => { if (!controller.signal.aborted) setPhotoStatus('error'); });
                }
            })
            .catch(error => {
                if (controller.signal.aborted) return;
                if (error instanceof Error && 'code' in error && error.code === 'LIST_ADULT_WARNING') {
                    setLoadError('Open the 18+ list and confirm your age before viewing this gift.');
                } else setLoadError("Couldn't load this gift.");
            })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [id, retry]));

    const deleteGift = async () => {
        await apiCall(`gifts/${id}`, { method: 'DELETE' });
        navigation.goBack();
    };

    const changeReservation = async (action: 'reserve' | 'unreserve', quantity?: number) => {
        if (reservationBusy.current || !gift?.reservation || gift.reservation === 'taken') return;
        reservationBusy.current = true;
        setSaving('reservation');
        setActionError('');
        try {
            const result = await apiCall<ReservationStatus>(`gifts/${id}/${action}`, {
                method: 'PATCH', ...(quantity === undefined ? {} : { body: { quantity } }),
            });
            const { reservation, purchased, reservedQuantity, availableQuantity } = result;
            setGift(current => current?.id === id ? { ...current, reservation, purchased, reservedQuantity, availableQuantity } : current);
            setEditingReservation(false);
            setReservationQuantity('1');
        } catch (err) {
            setActionError(err instanceof Error ? err.message : "Couldn't update this reservation. Try again");
            setRetry(value => value + 1);
        } finally {
            reservationBusy.current = false;
            setSaving(null);
        }
    };

    const changePurchase = async () => {
        if (reservationBusy.current || gift?.reservation !== 'mine') return;
        reservationBusy.current = true;
        setSaving('purchase');
        setActionError('');
        try {
            const { purchased } = await apiCall<{ purchased: boolean }>(`gifts/${id}/purchase`, { method: 'PATCH', body: { purchased: !gift.purchased } });
            setGift(current => current?.id === id ? { ...current, purchased } : current);
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Couldn't update purchase status. Try again.");
            setRetry(value => value + 1);
        } finally {
            reservationBusy.current = false;
            setSaving(null);
        }
    };

    const canRemove = role === 'owner' || (role === 'editor' && !closed);
    const canEdit = canRemove && !closed;
    const reservation = role === 'viewer' || role === 'editor' ? gift?.reservation : undefined;
    const purchased = reservation === 'mine' && gift?.purchased;
    // The previous beta backend doesn't send counts or support partial quantities.
    const available = gift?.availableQuantity;
    const reserved = gift?.reservedQuantity ?? 0;
    const multiGift = (gift?.quantity ?? 1) > 1 || reserved > 1;
    const showPicker = multiGift && available !== undefined && (reservation === 'available' || editingReservation);
    const maxQuantity = (available ?? 0) + reserved;
    const selectedQuantity = Number(reservationQuantity);
    const validQuantity = Number.isInteger(selectedQuantity) && selectedQuantity >= 1 && selectedQuantity <= maxQuantity;
    const productLink = gift?.url?.trim();
    const openProduct = async () => {
        if (!productLink || !/^https?:\/\//i.test(productLink)) return;
        setActionError('');
        try { await Linking.openURL(productLink); }
        catch { setActionError("Couldn't open the product link."); }
    };
    const price = formatGiftPrice(gift?.price);
    const priority = gift?.priority ? PRIORITY_LABELS[gift.priority] : undefined;
    const metrics = [
        { label: 'Quantity', value: String(gift?.quantity ?? 1) },
        ...(price ? [{ label: 'Price', value: price }] : []),
        ...(priority ? [{ label: 'Priority', value: priority }] : []),
    ];

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
            <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <View style={styles.intro}>
                    <CollectionBack label="Back to list" styles={styles} onPress={() => navigation.goBack()} />
                    <ScreenHeading title={gift?.name || 'Gift details'} glyph="box" tone="violet"
                        action={gift && canRemove && !loading && !loadError ? (
                            <RowActionsButton label="More gift actions" styles={styles} onPress={() => setGiftActionsOpen(true)} />
                        ) : null} />
                </View>
                {loading ? <ActivityIndicator color={styles.accent.color} accessibilityLabel="Loading gift" /> : loadError ? (
                    <View style={styles.card}>
                        <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text>
                        <CollectionButton label="Try again" styles={styles} onPress={() => setRetry(value => value + 1)} />
                    </View>
                ) : gift ? (
                    <>
                        {gift.has_image ? (
                            <View style={styles.giftPhotoFrame}>
                                {photoStatus !== 'loaded' ? (
                                    <>
                                        <HintGlyph name="image" color={styles.muted.color} size={28} />
                                        <Text style={styles.muted} accessibilityLiveRegion="polite">
                                            {photoStatus === 'loading' ? 'Loading photo…' : 'Photo unavailable'}
                                        </Text>
                                    </>
                                ) : null}
                                {photoUri && photoStatus !== 'error' ? (
                                    <Image source={{ uri: photoUri }} resizeMode="contain"
                                        style={[styles.giftPhoto, photoStatus === 'loading' && styles.giftPhotoHidden]}
                                        accessible={photoStatus === 'loaded'} accessibilityLabel="Gift photo"
                                        onLoad={() => setPhotoStatus('loaded')} onError={() => setPhotoStatus('error')} />
                                ) : null}
                            </View>
                        ) : null}
                        <View style={styles.card}>
                            <View style={styles.metaRow}>
                                {metrics.map(metric => <View key={metric.label} style={[styles.giftMetaTile, metric.label === 'Priority' && styles.giftPriorityTile]}>
                                    <Text style={styles.caption}>{metric.label}</Text>
                                    <Text style={styles.cardTitle}>{metric.value}</Text>
                                </View>)}
                            </View>
                            {gift.description ? <><Text style={styles.cardTitle}>Notes</Text><Text style={styles.muted}>{gift.description}</Text></> : null}
                            {productLink && /^https?:\/\//i.test(productLink) ? (
                                <CollectionButton label="Open product link" styles={styles} onPress={openProduct} />
                            ) : null}
                        </View>
                        <View style={styles.footer}>
                            {actionError ? <Text accessibilityRole="alert" style={styles.errorText}>{actionError}</Text> : null}
                            {reservation ? (
                                <View style={[styles.reservationCard, reservation === 'mine' && styles.reservationMine,
                                    reservation === 'taken' && styles.reservationTaken]} accessibilityLiveRegion="polite">
                                    <View style={styles.reservationHeading}>
                                        <HintGlyph name={reservation === 'mine' ? 'check' : reservation === 'taken' ? 'lock' : 'bookmark'}
                                            color={(reservation === 'mine' ? styles.reservationMineIcon
                                                : reservation === 'taken' ? styles.reservationTakenIcon : styles.reservationAvailableIcon).color} size={19} />
                                        <Text style={styles.reservationTitle}>
                                            {reservation === 'mine'
                                                ? multiGift && reserved ? (purchased ? `You purchased ${reserved}` : `You reserved ${reserved}`) : purchased ? 'Purchased' : 'Reserved by you'
                                                : reservation === 'taken' ? (multiGift ? 'None left to reserve' : 'Already reserved')
                                                : multiGift && available !== undefined ? `${available} available` : 'Available to reserve'}
                                        </Text>
                                    </View>
                                    <Text style={styles.muted}>
                                        {purchased ? 'Only you can see that this gift is purchased.' : reservation === 'taken' ? 'All requested items are reserved.' :
                                            guided && reservation === 'available' ? "Tap Reserve gift if you plan to buy it. This doesn't buy it, and the list owner won't see your reservation." :
                                            guided && reservation === 'mine' ? 'You can find this later under Your reservations on Home.' :
                                            'Reservations are hidden from the list owner.'}
                                    </Text>
                                    {reservation === 'mine' && multiGift && available !== undefined ? (
                                        <Text style={styles.caption}>{available} still available</Text>
                                    ) : null}
                                    {showPicker ? (
                                        <>
                                            <Text style={styles.caption}>Quantity to reserve</Text>
                                            <View style={styles.reservationHeading}>
                                                <CollectionButton label="−" accessibilityLabel="Decrease quantity" styles={styles}
                                                    disabled={saving !== null || selectedQuantity <= 1}
                                                    onPress={() => setReservationQuantity(String(Math.max(1, Math.min(maxQuantity, selectedQuantity - 1))))} />
                                                <TextInput style={styles.reservationQuantity} inputMode="numeric" maxLength={10}
                                                    accessibilityLabel="Quantity to reserve" editable={saving === null}
                                                    value={reservationQuantity} onChangeText={text => setReservationQuantity(text.replace(/[^0-9]/g, ''))} />
                                                <CollectionButton label="+" accessibilityLabel="Increase quantity" styles={styles}
                                                    disabled={saving !== null || selectedQuantity >= maxQuantity}
                                                    onPress={() => setReservationQuantity(String(Math.min(maxQuantity, selectedQuantity + 1)))} />
                                            </View>
                                            <CollectionButton label={saving ? 'Updating…' : editingReservation ? 'Save quantity' : validQuantity ? `Reserve ${selectedQuantity}` : 'Reserve'}
                                                tone="primary" styles={styles} disabled={saving !== null || !validQuantity}
                                                onPress={() => changeReservation('reserve', selectedQuantity)} />
                                            {editingReservation ? <CollectionButton label="Cancel" styles={styles} disabled={saving !== null}
                                                onPress={() => setEditingReservation(false)} /> : null}
                                        </>
                                    ) : reservation === 'mine' ? (
                                        <>
                                            <CollectionButton label={saving === 'purchase' ? 'Saving…' : purchased ? 'Mark as not purchased' : 'Mark as purchased'}
                                                tone={purchased ? 'secondary' : 'primary'} styles={styles} disabled={saving !== null} onPress={changePurchase} />
                                            {multiGift && !purchased && available !== undefined ? (
                                                <CollectionButton label="Change quantity" styles={styles} disabled={saving !== null} onPress={() => {
                                                    setReservationQuantity(String(reserved));
                                                    setEditingReservation(true);
                                                }} />
                                            ) : null}
                                            <CollectionButton label={saving === 'reservation' ? 'Updating…' : 'Release reservation'}
                                                styles={styles} disabled={saving !== null} onPress={() => changeReservation('unreserve')} />
                                        </>
                                    ) : reservation === 'available' ? (
                                        <CollectionButton label={saving === 'reservation' ? 'Updating…' : 'Reserve gift'}
                                            tone="primary" styles={styles} disabled={saving !== null} onPress={() => changeReservation('reserve', available !== undefined ? 1 : undefined)} />
                                    ) : null}
                                    {guided && reservation === 'mine' ? (
                                        <CollectionButton label="View your reservations" tone="primary" styles={styles}
                                            onPress={() => navigation.navigate('Reservations')} />
                                    ) : null}
                                </View>
                            ) : null}
                            {canEdit ? <CollectionButton label="Edit gift" styles={styles}
                                onPress={() => navigation.navigate('AddGift', { editGift: gift })} /> : null}
                        </View>
                    </>
                ) : null}
            </ScrollView>
            {giftActionsOpen && gift && canRemove && !loading && !loadError ? (
                <QuickActionModal title={gift.name || 'Gift'} action="Delete gift"
                    question="Delete this gift?" detail="This removes it from the list."
                    onClose={() => setGiftActionsOpen(false)} onConfirm={deleteGift} />
            ) : null}
        </SafeAreaView>
    );
};

export default GiftDetailsPage;
