import ScreenHeading from '@/components/screenHeading';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { CollectionBack, CollectionButton, CollectionRow, formatGiftPrice, PRIORITY_LABELS } from '@/components/collectionControls';
import EditListModal from '@/components/modals/editListModal';
import ShareListModal from '@/components/modals/shareListModal';
import { useAppNavigation } from '@/hooks/appNav';
import apiCall from '@/services/apiCall';
import { useListDetailStyles } from '@/styles';
import type { Gift, List, RootStackParamList } from '@/types';

const ListDetailsPage = () => {
    const { id, guide } = useRoute<RouteProp<RootStackParamList, 'ListDetail'>>().params;
    const navigation = useAppNavigation();
    const styles = useListDetailStyles();
    const [list, setList] = useState<List | null>(null);
    const [gifts, setGifts] = useState<Gift[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [deleteError, setDeleteError] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [editVisible, setEditVisible] = useState(false);
    const [shareVisible, setShareVisible] = useState(false);
    const [pinBusy, setPinBusy] = useState(false);
    const [pinError, setPinError] = useState('');
    const pinSubmitting = useRef(false);

    const fetchList = useCallback(async (signal?: AbortSignal) => {
        setLoading(true);
        setLoadError('');
        try {
            const result = await apiCall<{ list: List; gifts: Gift[] }>(`lists/${id}`, { signal });
            if (!signal?.aborted) {
                setList(result.list);
                setGifts(result.gifts);
            }
        } catch {
            if (!signal?.aborted) setLoadError("Couldn't load this list.");
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    }, [id]);

    useFocusEffect(useCallback(() => {
        const controller = new AbortController();
        void fetchList(controller.signal);
        return () => controller.abort();
    }, [fetchList]));

    const deleteList = async () => {
        if (deleting) return;
        setDeleting(true);
        setDeleteError('');
        try {
            await apiCall(`lists/${id}`, { method: 'DELETE' });
            navigation.goBack();
        } catch (err) {
            setDeleteError(err instanceof Error ? err.message : "Couldn't delete the list.");
        } finally {
            setDeleting(false);
        }
    };

    const togglePin = async () => {
        if (!list || pinSubmitting.current) return;
        pinSubmitting.current = true;
        setPinBusy(true);
        setPinError('');
        try {
            const { pinned_at } = await apiCall<{ pinned_at: string | null }>(`lists/${id}/pin`, {
                method: 'PATCH', body: { pinned: !list.pinned_at },
            });
            setList(current => current?.id === list.id ? { ...current, pinned_at } : current);
        } catch {
            setPinError("Couldn't update this shortcut. Try again.");
        } finally {
            pinSubmitting.current = false;
            setPinBusy(false);
        }
    };
    const isOwner = list?.role === 'owner';

    const renderGuide = () => {
        if (guide === 'shop' && !isOwner && gifts.length) return (
            <View style={[styles.card, styles.guideCard]}>
                <Text style={styles.cardTitle}>Choose a gift</Text>
                <Text style={styles.muted}>Tap a gift below to see its details and whether you can reserve it.</Text>
            </View>
        );
        if (guide !== 'make' || !isOwner) return null;
        if (!gifts.length) return (
            <View style={[styles.card, styles.guideCard]}>
                <Text style={styles.cardTitle}>Add your first gift</Text>
                <Text style={styles.muted}>Tap Add gift. You can type a gift name or paste a link from a store.</Text>
            </View>
        );
        return (
            <View style={[styles.card, styles.guideCard]}>
                <Text style={styles.cardTitle}>Ready to share?</Text>
                <Text style={styles.muted}>{list?.is_shareable
                    ? 'Tap Share, then search for the person by their HintDrop username. You can also keep the list to yourself.'
                    : 'To share, tap Edit list and turn on Allow new shares. Then tap Share and search by username.'}</Text>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
            <FlatList
                style={styles.container}
                contentContainerStyle={styles.content}
                data={loading || loadError ? [] : gifts}
                keyExtractor={gift => String(gift.id)}
                ListHeaderComponent={
                    <>
                        <View style={styles.intro}>
                            <View style={styles.listHeaderActions}>
                                <CollectionBack label="Back" styles={styles} onPress={() => navigation.goBack()} />
                                {list && !loading && !loadError ? <CollectionButton label={list.pinned_at ? 'Unpin list' : 'Pin to Home'}
                                    styles={styles} disabled={pinBusy} onPress={togglePin} /> : null}
                            </View>
                            {pinError ? <Text accessibilityRole="alert" style={styles.errorText}>{pinError}</Text> : null}
                            <ScreenHeading title={list?.name || 'Gift list'} glyph="list" subtitle={list?.description} />
                        </View>
                        {loading ? <ActivityIndicator color={styles.accent.color} accessibilityLabel="Loading gifts" /> : loadError ? (
                            <View style={styles.card}>
                                <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text>
                                <CollectionButton label="Try again" styles={styles} onPress={() => { void fetchList(); }} />
                            </View>
                        ) : (
                            <>
                                {renderGuide()}
                                {isOwner ? (
                                    <View style={styles.actions}>
                                        <CollectionButton label="+ Add gift" tone="primary" styles={styles}
                                            onPress={() => navigation.navigate('AddGift', { listId: id, guided: guide === 'make' })} />
                                        <View style={styles.secondaryRow}>
                                            <CollectionButton label="Edit list" styles={styles} style={styles.rowAction} onPress={() => setEditVisible(true)} />
                                            <CollectionButton label="Share" styles={styles} style={styles.rowAction} onPress={() => setShareVisible(true)} />
                                        </View>
                                    </View>
                                ) : null}
                                <View style={styles.sectionHeader}>
                                    <Text accessibilityRole="header" style={styles.sectionTitle}>Gifts</Text>
                                    <Text style={styles.count}>{gifts.length}</Text>
                                </View>
                            </>
                        )}
                    </>
                }
                ListEmptyComponent={!loading && !loadError ? (
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>No gifts yet</Text>
                        <Text style={styles.muted}>{isOwner ? 'Add a gift to get this list started.' : "There's nothing on this list yet."}</Text>
                    </View>
                ) : undefined}
                renderItem={({ item }) => {
                    const details = [formatGiftPrice(item.price), item.quantity && item.quantity > 1 ? `Qty ${item.quantity}` : undefined,
                        item.priority ? PRIORITY_LABELS[item.priority] : undefined,
                        item.reservation === 'mine' ? 'Reserved by you' : item.reservation === 'taken' ? 'Reserved' : undefined].filter(Boolean).join(' · ');
                    return <CollectionRow title={item.name || 'Untitled gift'} subtitle={details || undefined} styles={styles}
                        onPress={() => navigation.navigate('GiftDetail', { id: item.id, guided: guide === 'shop' })} />;
                }}
                ListFooterComponent={!loading && !loadError && isOwner ? (
                    <View style={styles.footer}>
                        {confirmDelete ? (
                            <View style={styles.card}>
                                <Text style={styles.cardTitle}>Delete this list?</Text>
                                <Text style={styles.muted}>This removes the list and its gifts.</Text>
                                {deleteError ? <Text accessibilityRole="alert" style={styles.errorText}>{deleteError}</Text> : null}
                                <View style={styles.secondaryRow}>
                                    <CollectionButton label="Keep list" styles={styles} style={styles.rowAction} disabled={deleting}
                                        onPress={() => { setConfirmDelete(false); setDeleteError(''); }} />
                                    <CollectionButton label={deleting ? 'Deleting…' : 'Delete list'} tone="danger" styles={styles}
                                        style={styles.rowAction} disabled={deleting} onPress={deleteList} />
                                </View>
                            </View>
                        ) : <CollectionButton label="Delete list…" tone="quietDanger" styles={styles} onPress={() => setConfirmDelete(true)} />}
                    </View>
                ) : undefined}
            />
            {isOwner ? (
                <>
                    {list && editVisible ? (
                        <EditListModal key={list.id} list={list} onClose={() => setEditVisible(false)}
                            onSaved={changes => {
                                setList(current => current?.id === list.id ? { ...current, ...changes } : current);
                                setEditVisible(false);
                            }} />
                    ) : null}
                    {list && shareVisible ? (
                        <ShareListModal key={list.id} onClose={() => setShareVisible(false)} list={list} />
                    ) : null}
                </>
            ) : null}
        </SafeAreaView>
    );
};

export default ListDetailsPage;
