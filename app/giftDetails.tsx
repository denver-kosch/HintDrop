import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { CollectionBack, CollectionButton, formatGiftPrice, PRIORITY_LABELS } from '@/components/collectionControls';
import { useAppNavigation } from '@/hooks/appNav';
import { HintGlyph } from '@/hooks/icons';
import apiCall from '@/services/apiCall';
import { getGiftPhoto } from '@/services/giftPhoto';
import { useGiftDetailStyles } from '@/styles';
import type { Gift, GiftReservation, RootStackParamList } from '@/types';

const GiftDetailsPage = () => {
    const { id, guided } = useRoute<RouteProp<RootStackParamList, 'GiftDetail'>>().params;
    const navigation = useAppNavigation();
    const styles = useGiftDetailStyles();
    const [gift, setGift] = useState<Gift | null>(null);
    const [role, setRole] = useState<string>();
    const [closed, setClosed] = useState(false);
    const [saving, setSaving] = useState<'reservation' | 'purchase' | null>(null);
    const reservationBusy = useRef(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [actionError, setActionError] = useState('');
    const [photoUri, setPhotoUri] = useState<string>();
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [retry, setRetry] = useState(0);

    useFocusEffect(useCallback(() => {
        const controller = new AbortController();
        setLoading(true);
        setLoadError('');
        setGift(null);
        setPhotoUri(undefined);
        apiCall<{ gift: Gift; role: string; is_closed?: boolean }>(`gifts/${id}`, { signal: controller.signal })
            .then(result => {
                if (controller.signal.aborted) return;
                setGift(result.gift);
                setRole(result.role);
                setClosed(Boolean(result.is_closed));
                if (result.gift.has_image) {
                    void getGiftPhoto(id, controller.signal)
                        .then(uri => { if (!controller.signal.aborted) setPhotoUri(uri); })
                        .catch(() => { /* Keep gift details available if the photo cannot load. */ });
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
        if (deleting) return;
        setDeleting(true);
        setActionError('');
        try {
            await apiCall(`gifts/${id}`, { method: 'DELETE' });
            navigation.goBack();
        } catch (err) {
            setActionError(err instanceof Error ? err.message : "Couldn't delete the gift");
        } finally {
            setDeleting(false);
        }
    };

    const changeReservation = async () => {
        if (reservationBusy.current || (gift?.reservation !== 'available' && gift?.reservation !== 'mine')) return;
        reservationBusy.current = true;
        setSaving('reservation');
        setActionError('');
        try {
            const action = gift.reservation === 'mine' ? 'unreserve' : 'reserve';
            const { reservation, purchased } = await apiCall<{ reservation: GiftReservation; purchased?: boolean }>(
                `gifts/${id}/${action}`, { method: 'PATCH' });
            setGift(current => current?.id === id ? { ...current, reservation, purchased } : current);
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
            <ScrollView style={styles.container} contentContainerStyle={styles.content}>
                <View style={styles.intro}>
                    <CollectionBack label="Back to list" styles={styles} onPress={() => navigation.goBack()} />
                    <View style={styles.giftTitleRow}>
                        <View style={styles.giftMark}><HintGlyph name="box" color={styles.giftMarkColor.color} size={21} /></View>
                        <Text accessibilityRole="header" style={styles.giftTitle}>{gift?.name || 'Gift details'}</Text>
                    </View>
                </View>
                {loading ? <ActivityIndicator color={styles.accent.color} accessibilityLabel="Loading gift" /> : loadError ? (
                    <View style={styles.card}>
                        <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text>
                        <CollectionButton label="Try again" styles={styles} onPress={() => setRetry(value => value + 1)} />
                    </View>
                ) : gift ? (
                    <>
                        {photoUri ? (
                            <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="contain" accessibilityLabel="Gift photo"
                                onError={() => setPhotoUri(undefined)} />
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
                                            {reservation === 'mine' ? (purchased ? 'Purchased' : 'Reserved by you') : reservation === 'taken' ? 'Already reserved' : 'Available to reserve'}
                                        </Text>
                                    </View>
                                    <Text style={styles.muted}>
                                        {purchased ? 'Only you can see that this gift is purchased.' : reservation === 'taken' ? 'Someone else has this gift covered.' :
                                            guided && reservation === 'available' ? "Tap Reserve gift if you plan to buy it. This doesn't buy it, and the list owner won't see your reservation." :
                                            guided && reservation === 'mine' ? 'You can find this later under Your reservations on Home.' :
                                            'Reservations are hidden from the list owner.'}
                                    </Text>
                                    {reservation === 'mine' ? (
                                        <CollectionButton label={saving === 'purchase' ? 'Saving…' : purchased ? 'Mark as not purchased' : 'Mark as purchased'}
                                            tone={purchased ? 'secondary' : 'primary'} styles={styles} disabled={saving !== null} onPress={changePurchase} />
                                    ) : null}
                                    {reservation !== 'taken' ? (
                                        <CollectionButton label={saving === 'reservation' ? 'Updating…' : reservation === 'mine' ? 'Release reservation' : 'Reserve gift'}
                                            tone={reservation === 'mine' ? 'secondary' : 'primary'} styles={styles} disabled={saving !== null} onPress={changeReservation} />
                                    ) : null}
                                    {guided && reservation === 'mine' ? (
                                        <CollectionButton label="View your reservations" tone="primary" styles={styles}
                                            onPress={() => navigation.navigate('Reservations')} />
                                    ) : null}
                                </View>
                            ) : null}
                            {canEdit && !confirmDelete ? <CollectionButton label="Edit gift" styles={styles}
                                onPress={() => navigation.navigate('AddGift', { editGift: gift })} /> : null}
                            {canRemove && (confirmDelete ? (
                                <View style={styles.card}>
                                    <Text style={styles.cardTitle}>Delete this gift?</Text>
                                    <Text style={styles.muted}>This removes it from the list.</Text>
                                    <View style={styles.secondaryRow}>
                                        <CollectionButton label="Keep gift" styles={styles} style={styles.rowAction} disabled={deleting}
                                            onPress={() => { setConfirmDelete(false); setActionError(''); }} />
                                        <CollectionButton label={deleting ? 'Deleting…' : 'Delete gift'} tone="danger" styles={styles}
                                            style={styles.rowAction} disabled={deleting} onPress={deleteGift} />
                                    </View>
                                </View>
                            ) : <CollectionButton label="Delete gift…" tone="quietDanger" styles={styles} onPress={() => setConfirmDelete(true)} />)}
                        </View>
                    </>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
};

export default GiftDetailsPage;
