import ScreenHeading from '@/components/screenHeading';
import ShoppingGuideStep from '@/components/shoppingGuideStep';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute, type RouteProp } from '@react-navigation/native';
import { CollectionBack, CollectionButton, CollectionRow, RowActionsButton, formatGiftPrice, PRIORITY_LABELS } from '@/components/collectionControls';
import EditListModal from '@/components/modals/editListModal';
import QuickActionModal from '@/components/modals/quickActionModal';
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
    const [listActionsOpen, setListActionsOpen] = useState(false);
    const [actionGift, setActionGift] = useState<Gift>();
    const [editVisible, setEditVisible] = useState(false);
    const [shareVisible, setShareVisible] = useState(false);
    const [reportListId, setReportListId] = useState<number>();
    const [sharingListId, setSharingListId] = useState<number>();
    const [closed, setClosed] = useState(false);
    const [appealListId, setAppealListId] = useState<number>();
    const [reported, setReported] = useState<{ listId: number; notice: string }>();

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
                    setLoadError('Kindwink staff closed this list. Its gifts are no longer available.');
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
        try {
            await apiCall(`lists/${id}`, { method: 'DELETE', body: { expectedGiftCount: gifts.length } });
            navigation.goBack();
        } catch (err) {
            if (err instanceof Error && 'code' in err && err.code === 'LIST_GIFT_COUNT_CHANGED') void fetchList();
            throw err;
        }
    };

    const togglePin = async () => {
        if (!list) return;
        const { pinned_at } = await apiCall<{ pinned_at: string | null }>(`lists/${id}/pin`, {
            method: 'PATCH', body: { pinned: !list.pinned_at },
        });
        setList(current => current?.id === list.id ? { ...current, pinned_at } : current);
    };
    const isOwner = list?.role === 'owner';
    const ownerClosed = Boolean(isOwner && list?.is_closed);
    const shoppingGuide = guide === 'shop' && Boolean(list && !isOwner);
    const canDeleteGift = isOwner || (list?.role === 'editor' && !list.is_closed);
    const removeGift = async () => {
        if (!actionGift) return;
        await apiCall(`gifts/${actionGift.id}`, { method: 'DELETE' });
        setGifts(current => current.filter(gift => gift.id !== actionGift.id));
    };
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
        if (shoppingGuide && gifts.length) {
            const noNewGifts = gifts.every(gift => gift.reservation === 'taken' || gift.reservation === 'mine');
            return (
                <ShoppingGuideStep step={2} title={noNewGifts ? 'No new gifts to reserve' : 'Choose a gift'} styles={styles}>
                    <Text style={styles.muted}>{noNewGifts
                        ? 'Try another list for more ideas, or open a gift you already reserved to see its details.'
                        : 'Look for Available to reserve under a gift. Tap it to see the details and reserve it.'}</Text>
                    {noNewGifts ? <CollectionButton label="Choose another list" styles={styles} onPress={() => navigation.goBack()} /> : null}
                </ShoppingGuideStep>
            );
        }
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
                    ? 'Tap Share, then search for the person by their Kindwink username. You can also keep the list to yourself.'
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
                            <CollectionBack label="Back" styles={styles} onPress={() => navigation.goBack()} />
                            <ScreenHeading title={adultWarning ? '18+ list' : !loading && !loadError && list?.name || 'Gift list'} glyph="list"
                                subtitle={!loading && !loadError && !adultWarning ? list?.description : undefined}
                                action={list && !list.is_closed && !loading && !loadError && !adultWarning ? (
                                    <RowActionsButton label="More list actions" styles={styles} onPress={() => setListActionsOpen(true)} />
                                ) : null} />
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
                                        <CollectionButton label="Community guidelines" styles={styles} onPress={() => navigation.navigate('CommunityGuidelines')} />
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
                ListEmptyComponent={!loading && !loadError && !adultWarning ? shoppingGuide ? (
                    <ShoppingGuideStep step={2} title="No gifts on this list yet" styles={styles}>
                        <Text style={styles.muted}>Try another shared list or check this one again later.</Text>
                        <CollectionButton label="Choose another list" styles={styles} onPress={() => navigation.goBack()} />
                    </ShoppingGuideStep>
                ) : (
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>No gifts yet</Text>
                        <Text style={styles.muted}>{isOwner ? 'Add a gift to get this list started.' : "There's nothing on this list yet."}</Text>
                    </View>
                ) : undefined}
                renderItem={({ item }) => {
                    const details = [formatGiftPrice(item.price), item.quantity && item.quantity > 1 ? `Qty ${item.quantity}` : undefined,
                        item.priority ? PRIORITY_LABELS[item.priority] : undefined,
                        item.reservation === 'mine' ? (item.reservedQuantity && (item.quantity ?? 1) > 1
                            ? `You reserved ${item.reservedQuantity}` : 'Reserved by you') : item.reservation === 'taken' ? 'Reserved' : undefined,
                        item.availableQuantity !== undefined && (item.quantity ?? 1) > 1 ? `${item.availableQuantity} available` : undefined].filter(Boolean).join(' · ');
                    return <CollectionRow title={item.name || 'Untitled gift'} subtitle={details || undefined} styles={styles}
                        caption={shoppingGuide && item.reservation === 'available' ? 'Available to reserve' : undefined}
                        onPress={() => shoppingGuide
                            ? navigation.push('GiftDetail', { id: item.id, guided: true })
                            : navigation.navigate('GiftDetail', { id: item.id, guided: false })}
                        onActions={canDeleteGift ? () => setActionGift(item) : undefined} />;
                }}
            />
            {listActionsOpen && list && !list.is_closed && !adultWarning ? (
                <QuickActionModal title={list.name || 'Gift list'}
                    quickAction={{ label: list.pinned_at ? 'Unpin list' : 'Pin to Home', run: togglePin }}
                    onClose={() => setListActionsOpen(false)}
                    {...(isOwner ? {
                        action: 'Delete list',
                        question: gifts.length
                            ? `Delete this list and its ${gifts.length} ${gifts.length === 1 ? 'gift' : 'gifts'}?`
                            : 'Delete this list?',
                        detail: 'This removes the list for everyone it was shared with.',
                        onConfirm: deleteList,
                    } : {})} />
            ) : null}
            {actionGift && canDeleteGift && !loading && !adultWarning ? (
                <QuickActionModal title={actionGift.name || 'Gift'} action="Delete gift"
                    question={`Delete ${actionGift.name || 'this gift'}?`}
                    detail="This removes the gift from the list."
                    onClose={() => setActionGift(undefined)} onConfirm={removeGift} />
            ) : null}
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
