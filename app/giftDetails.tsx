import { useCallback, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { CollectionBack, CollectionButton, RowActionsButton, formatGiftPrice, PRIORITY_LABELS } from '@/components/collectionControls';
import { useAppNavigation } from '@/hooks/appNav';
import QuickActionModal from '@/components/modals/quickActionModal';
import ShoppingGuideStep from '@/components/shoppingGuideStep';
import { HintGlyph } from '@/hooks/icons';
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
    const [titleExpanded, setTitleExpanded] = useState(false);
    const [retry, setRetry] = useState(0);
    const [justReserved, setJustReserved] = useState(false);
    const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
    const reservationTop = useRef(0);

    useFocusEffect(useCallback(() => {
        const controller = new AbortController();
        setLoading(true);
        setLoadError('');
        setGift(null);
        setTitleExpanded(false);
        setJustReserved(false);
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
            if (guided && action === 'reserve' && gift.reservation === 'available' && reservation === 'mine') setJustReserved(true);
            if (action === 'unreserve') setJustReserved(false);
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
    const title = gift?.name || 'Gift details';
    const titleLength = Array.from(title).length;
    const longTitle = titleLength > 72;
    const titleSize = titleLength > 110 ? styles.giftTitleSmall : longTitle ? styles.giftTitleCompact : undefined;
    const price = formatGiftPrice(gift?.price);
    const priority = gift?.priority ? PRIORITY_LABELS[gift.priority] : undefined;
    const metrics = [
        { label: 'Quantity', value: String(gift?.quantity ?? 1) },
        ...(price ? [{ label: 'Price', value: price }] : []),
        ...(priority ? [{ label: 'Priority', value: priority }] : []),
    ];

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
            <ScrollView ref={scroll} style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <View style={styles.giftToolbar}>
                    <CollectionBack label="Back to list" styles={styles} onPress={() => navigation.goBack()} />
                    {gift && canRemove && !loading && !loadError ? (
                        <RowActionsButton label="More gift actions" styles={styles} onPress={() => setGiftActionsOpen(true)} />
                    ) : null}
                </View>
                {loading ? <ActivityIndicator color={styles.accent.color} accessibilityLabel="Loading gift" /> : loadError ? (
                    <View style={styles.card}>
                        <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text>
                        <CollectionButton label="Try again" styles={styles} onPress={() => setRetry(value => value + 1)} />
                    </View>
                ) : gift ? (
                    <>
                        {guided && reservation ? (
                            <ShoppingGuideStep step={3} styles={styles}
                                title={reservation === 'taken' ? 'This gift is already reserved' : reservation === 'mine'
                                    ? 'Your reservation' : 'Reserve this gift'}>
                                <Text style={styles.muted}>{reservation === 'taken'
                                    ? 'Go back to the list and look for another gift marked Available to reserve.'
                                    : reservation === 'mine' ? 'You can see or manage this gift under Your reservations.'
                                    : showPicker ? 'Review the gift, then choose how many you plan to buy. Reserving does not buy anything.'
                                        : 'Review the gift, then tap Reserve gift if you plan to buy it.'}</Text>
                                {!justReserved ? <CollectionButton styles={styles}
                                    label={reservation === 'taken' ? 'Choose another gift' : reservation === 'mine' ? 'View your reservations' : 'Go to reservation'}
                                    onPress={() => {
                                        if (reservation === 'taken') navigation.goBack();
                                        else if (reservation === 'mine') navigation.navigate('Reservations');
                                        else scroll.current?.scrollTo({ y: reservationTop.current, animated: true });
                                    }} /> : null}
                            </ShoppingGuideStep>
                        ) : null}
                        <View style={styles.giftSummary}>
                            <Text accessibilityRole="header" style={[styles.giftTitle, titleSize]}
                                numberOfLines={longTitle && !titleExpanded ? 3 : undefined}>{title}</Text>
                            {longTitle ? (
                                <Pressable accessibilityRole="button" accessibilityState={{ expanded: titleExpanded }}
                                    style={styles.giftTitleToggle} onPress={() => setTitleExpanded(value => !value)}>
                                    <Text style={styles.backText}>{titleExpanded ? 'Show less' : 'Show full name'}</Text>
                                </Pressable>
                            ) : null}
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
                            <View style={styles.metaRow}>
                                {metrics.map(metric => <View key={metric.label} style={[styles.giftMetaTile, metric.label === 'Priority' && styles.giftPriorityTile]}>
                                    <Text style={styles.caption}>{metric.label}</Text>
                                    <Text style={styles.giftMetaValue}>{metric.value}</Text>
                                </View>)}
                            </View>
                            {gift.description ? <><Text style={styles.cardTitle}>Notes</Text><Text style={styles.muted}>{gift.description}</Text></> : null}
                            {productLink && /^https?:\/\//i.test(productLink) ? (
                                <CollectionButton label="Open product link" styles={styles} onPress={openProduct} />
                            ) : null}
                        </View>
                        <View style={styles.footer} onLayout={guided ? ({ nativeEvent }) => { reservationTop.current = nativeEvent.layout.y; } : undefined}>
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
                                                ? purchased ? (multiGift && reserved ? `You purchased ${reserved}` : 'Purchased')
                                                    : guided && justReserved ? 'Reserved!' : (multiGift && reserved ? `You reserved ${reserved}` : 'Reserved by you')
                                                : reservation === 'taken' ? (multiGift ? 'None left to reserve' : 'Already reserved')
                                                : multiGift && available !== undefined ? `${available} available` : 'Available to reserve'}
                                        </Text>
                                    </View>
                                    <Text style={styles.muted}>
                                        {purchased ? 'Only you can see that this gift is purchased.' : reservation === 'taken' ? 'All requested items are reserved.' :
                                            guided && reservation === 'mine' && justReserved
                                                ? "No purchase was made, and the list owner can't see your reservation."
                                                : 'Reservations are hidden from the list owner.'}
                                    </Text>
                                    {guided && reservation === 'mine' && justReserved && !purchased && multiGift && reserved > 0 ? (
                                        <Text style={styles.caption}>Quantity reserved: {reserved}</Text>
                                    ) : null}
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
                                    {guided && reservation === 'mine' && justReserved ? (
                                        <CollectionButton label="View your reservations" styles={styles}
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
