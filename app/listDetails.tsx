import ScreenHeading from '@/components/screenHeading';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { CollectionBack, CollectionButton, CollectionRow, formatGiftPrice, PRIORITY_LABELS } from '@/components/collectionControls';
import EditListModal from '@/components/modals/editListModal';
import ShareListModal from '@/components/modals/shareListModal';
import ReportListModal from '@/components/modals/reportListModal';
import SharedListActionsModal from '@/components/modals/sharedListActionsModal';
import ListAppealModal from '@/components/modals/listAppealModal';
import { supabase } from '@/services/supabaseClient';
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
    const [adultWarning, setAdultWarning] = useState(false);
    const [confirmingAge, setConfirmingAge] = useState(false);
    const [deleteError, setDeleteError] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [editVisible, setEditVisible] = useState(false);
    const [shareVisible, setShareVisible] = useState(false);
    const [reportListId, setReportListId] = useState<number>();
    const [sharingListId, setSharingListId] = useState<number>();
    const [closed, setClosed] = useState(false);
    const [appealListId, setAppealListId] = useState<number>();
    const [reported, setReported] = useState<{ listId: number; notice: string }>();
    const [pinBusy, setPinBusy] = useState(false);
    const [pinError, setPinError] = useState('');
    const pinSubmitting = useRef(false);

    const fetchList = useCallback(async (signal?: AbortSignal) => {
        setLoading(true);
        setLoadError('');
        setAdultWarning(false);
        setClosed(false);
        try {
            const result = await apiCall<{ list: List; gifts: Gift[] }>(`lists/${id}`, { signal });
            if (!signal?.aborted) {
                setList(result.list);
                setGifts(result.gifts);
            }
        } catch (error) {
            if (!signal?.aborted) {
                setList(null);
                setGifts([]);
                if (error instanceof Error && 'code' in error && error.code === 'LIST_ADULT_WARNING') setAdultWarning(true);
                else if (error instanceof Error && 'code' in error && error.code === 'LIST_CLOSED') {
                    setClosed(true);
                    setLoadError('HintDrop staff closed this list. Its gifts are no longer available.');
                } else setLoadError("Couldn't load this list.");
            }
        } finally {
            if (!signal?.aborted) setLoading(false);
        }
    }, [id]);

    useFocusEffect(useCallback(() => {
        const controller = new AbortController();
        void fetchList(controller.signal);
        return () => controller.abort();
    }, [fetchList]));

    const confirmAge = async () => {
        if (confirmingAge) return;
        setConfirmingAge(true);
        setLoadError('');
        try {
            await apiCall(`lists/${id}/confirm-adult`, { method: 'POST', body: { isAdult: true } });
            await fetchList();
        } catch {
            setLoadError('Could not confirm. Try again.');
        } finally {
            setConfirmingAge(false);
        }
    };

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
    const ownerClosed = Boolean(isOwner && list?.is_closed);
    const canUseSharingOptions = Boolean(supabase && (adultWarning || (list && !isOwner)));
    const sharingButton = canUseSharingOptions ? (
        <CollectionButton label="Sharing options" styles={styles} onPress={() => setSharingListId(id)} />
    ) : null;
    const reportButton = canUseSharingOptions ? (
        reported?.listId === id
            ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{reported.notice}</Text>
            : <CollectionButton label="Report list" styles={styles} onPress={() => setReportListId(id)} />
    ) : null;

    const renderGuide = () => {
        if (guide === 'shop' && !isOwner && gifts.length) return (
            <View style={[styles.card, styles.guideCard]}>
                <Text style={styles.cardTitle}>Choose a gift</Text>
                <Text style={styles.muted}>Tap a gift below to see its details and whether you can reserve it.</Text>
            </View>
        );
        if (guide !== 'make' || !isOwner || ownerClosed) return null;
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
                data={loading || loadError || adultWarning ? [] : gifts}
                keyExtractor={gift => String(gift.id)}
                ListHeaderComponent={
                    <>
                        <View style={styles.intro}>
                            <View style={styles.listHeaderActions}>
                                <CollectionBack label="Back" styles={styles} onPress={() => navigation.goBack()} />
                                {list && !ownerClosed && !loading && !loadError && !adultWarning ? <CollectionButton label={list.pinned_at ? 'Unpin list' : 'Pin to Home'}
                                    styles={styles} disabled={pinBusy} onPress={togglePin} /> : null}
                            </View>
                            {pinError ? <Text accessibilityRole="alert" style={styles.errorText}>{pinError}</Text> : null}
                            <ScreenHeading title={adultWarning ? '18+ list' : !loading && !loadError && list?.name || 'Gift list'} glyph="list"
                                subtitle={!loading && !loadError && !adultWarning ? list?.description : undefined} />
                            {!loading && !adultWarning && list?.is_adult ? <Text style={styles.muted}>18+ · Adults only</Text> : null}
                            {!loading && !loadError && !adultWarning && canUseSharingOptions ? (
                                <View style={styles.secondaryRow}>{reportButton}{sharingButton}</View>
                            ) : null}
                        </View>
                        {loading ? <ActivityIndicator color={styles.accent.color} accessibilityLabel="Loading gifts" /> : adultWarning ? (
                            <View style={[styles.card, styles.guideCard]}>
                                <Text style={styles.cardTitle}>This list is for adults</Text>
                                <Text style={styles.muted}>Only continue if you are 18 or older. If you are under 18, go back.</Text>
                                {loadError ? <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text> : null}
                                <CollectionButton label={confirmingAge ? 'Opening…' : "I'm 18 or older"} tone="primary"
                                    styles={styles} disabled={confirmingAge} onPress={confirmAge} />
                                <View style={styles.secondaryRow}>{reportButton}{sharingButton}</View>
                            </View>
                        ) : loadError ? (
                            <View style={styles.card}>
                                <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text>
                                {!closed ? <CollectionButton label="Try again" styles={styles} onPress={() => { void fetchList(); }} /> : null}
                            </View>
                        ) : (
                            <>
                                {renderGuide()}
                                {ownerClosed ? (
                                    <View style={styles.card}>
                                        <Text style={styles.cardTitle}>This list is closed</Text>
                                        <Text style={styles.muted}>People you shared it with can’t see it. You can open a gift below to remove it, then ask staff to review the list again.</Text>
                                        <CollectionButton label="Appeal closure" styles={styles} onPress={() => setAppealListId(id)} />
                                    </View>
                                ) : isOwner ? (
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
                ListEmptyComponent={!loading && !loadError && !adultWarning ? (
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
                ListFooterComponent={!loading && !loadError && isOwner && !ownerClosed ? (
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
            {sharingListId === id && !loading && canUseSharingOptions ? (
                <SharedListActionsModal listId={id} canBlock={!adultWarning} onClose={() => setSharingListId(undefined)}
                    onDone={() => {
                        setSharingListId(undefined);
                        if (navigation.canGoBack()) navigation.goBack();
                        else navigation.navigate('Main', { screen: 'List' });
                    }} />
            ) : null}
            {reportListId === id && !loading && reportButton ? (
                <ReportListModal listId={id} onClose={() => setReportListId(undefined)}
                    onReported={alreadyReported => {
                        setReported({ listId: id, notice: alreadyReported ? 'You already have a report awaiting review.' : 'Report sent. Thank you.' });
                        setReportListId(undefined);
                    }} />
            ) : null}
            {ownerClosed && appealListId === id ? <ListAppealModal listId={id} onClose={() => setAppealListId(undefined)} /> : null}
            {isOwner && !ownerClosed ? (
                <>
                    {list && editVisible ? (
                        <EditListModal key={list.id} list={list} onClose={() => setEditVisible(false)}
                            onSaved={changes => {
                                setList(current => current?.id === list.id ? { ...current, ...changes } : current);
                                setEditVisible(false);
                                if (changes.adult_by_owner !== undefined) void fetchList();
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
