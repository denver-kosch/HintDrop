import ScreenHeading from '@/components/screenHeading';
import { useCallback, useState } from 'react';
import { ActivityIndicator, SectionList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CollectionButton, CollectionRow } from '@/components/collectionControls';
import QuickActionModal from '@/components/modals/quickActionModal';
import { useAppNavigation } from '@/hooks/appNav';
import { useToken } from '@/hooks/storeHooks';
import apiCall from '@/services/apiCall';
import { supabase } from '@/services/supabaseClient';
import { useListStyles } from '@/styles';
import type { List } from '@/types';

type RemovedListNotice = { id: string };

type ListRow = List & { membership?: { pinned_at?: string | null }; needs_adult_confirmation?: boolean };
type Lists = { owned: ListRow[]; shared: ListRow[] };
const EMPTY_LISTS: Lists = { owned: [], shared: [] };

const ListsPage = () => {
    const token = useToken();
    const styles = useListStyles();
    const navigation = useAppNavigation();
    const [lists, setLists] = useState<Lists>(EMPTY_LISTS);
    const [loading, setLoading] = useState(Boolean(token));
    const [error, setError] = useState('');
    const [notices, setNotices] = useState<RemovedListNotice[]>([]);
    const [requestCount, setRequestCount] = useState<{ token: string; count: number }>();
    const [dismissing, setDismissing] = useState<string>();
    const [noticeError, setNoticeError] = useState('');
    const [retry, setRetry] = useState(0);
    const [actionList, setActionList] = useState<{ list: ListRow; owned: boolean }>();

    useFocusEffect(useCallback(() => {
        if (!token) {
            setLists(EMPTY_LISTS);
            setNotices([]);
            setRequestCount(undefined);
            setActionList(undefined);
            setNoticeError('');
            setLoading(false);
            setError('');
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        setError('');
        apiCall<{ lists: Lists }>('lists', { signal: controller.signal, body: { include: 'gift-counts' } })
            .then(result => { if (!controller.signal.aborted) setLists(result.lists); })
            .catch(() => { if (!controller.signal.aborted) setError("Couldn't load your lists."); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        if (supabase) {
            apiCall<{ requests: { id: number }[] }>('users/me/list-requests', { signal: controller.signal })
                .then(result => {
                    if (!controller.signal.aborted) setRequestCount({ token, count: result.requests.length });
                })
                .catch(() => { if (!controller.signal.aborted) setRequestCount(undefined); });
            apiCall<{ notices: RemovedListNotice[] }>('users/me/removed-lists', { signal: controller.signal })
                .then(result => { if (!controller.signal.aborted) setNotices(result.notices); })
                .catch(() => {});
        }
        return () => controller.abort();
    }, [token, retry]));

    const dismissNotice = async (id: string) => {
        if (dismissing) return;
        setDismissing(id);
        setNoticeError('');
        try {
            await apiCall('users/me/removed-lists/' + id, { method: 'DELETE' });
            setNotices(previous => previous.filter(notice => notice.id !== id));
            setRetry(value => value + 1);
        } catch {
            setNoticeError('Could not dismiss that notice. Try again.');
        } finally {
            setDismissing(undefined);
        }
    };

    const removeList = async () => {
        if (!actionList) return;
        const { list, owned } = actionList;
        try {
            await apiCall(owned ? `lists/${list.id}` : `lists/${list.id}/membership`, {
                method: 'DELETE',
                ...(owned && list.gift_count !== undefined ? { body: { expectedGiftCount: list.gift_count } } : {}),
            });
            setLists(current => owned
                ? { ...current, owned: current.owned.filter(entry => entry.id !== list.id) }
                : { ...current, shared: current.shared.filter(entry => entry.id !== list.id) });
        } catch (err) {
            if (err instanceof Error && 'code' in err && err.code === 'LIST_GIFT_COUNT_CHANGED') {
                setRetry(value => value + 1);
            }
            throw err;
        }
    };

    const togglePin = async () => {
        if (!actionList) return;
        const { list, owned } = actionList;
        const { pinned_at } = await apiCall<{ pinned_at: string | null }>(`lists/${list.id}/pin`, {
            method: 'PATCH', body: { pinned: !list.membership?.pinned_at },
        });
        const section = owned ? 'owned' : 'shared';
        setLists(current => ({ ...current, [section]: current[section].map(entry => entry.id === list.id
            ? { ...entry, membership: { ...entry.membership, pinned_at } } : entry) }));
    };

    const pending = requestCount && requestCount.token === token ? requestCount.count : 0;
    const requestBadge = pending > 0 ? String(pending) : undefined;
    const requestsLabel = pending > 0 ? `List requests, ${pending} pending` : 'List requests';
    const actionName = actionList?.list.name || 'this list';
    const giftCount = actionList?.list.gift_count;
    const deleteQuestion = giftCount
        ? `Delete ${actionName} and its ${giftCount} ${giftCount === 1 ? 'gift' : 'gifts'}?`
        : `Delete ${actionName}?`;

    const sections = !token || loading || error ? [] : [
        { key: 'owned', title: 'Your lists', data: lists.owned, empty: 'No lists yet. Create one to start adding gifts.' },
        { key: 'shared', title: 'Shared with you', data: lists.shared, empty: 'Lists other people share with you will appear here.' },
    ];

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <SectionList
                style={styles.container}
                contentContainerStyle={styles.content}
                sections={sections}
                stickySectionHeadersEnabled={false}
                keyExtractor={list => String(list.id)}
                ListHeaderComponent={
                    <View style={styles.intro}>
                        <ScreenHeading title="Lists" glyph="list" subtitle="Your wishlists and the ones shared with you." />
                        {token ? <CollectionButton label="+ New list" styles={styles} tone="primary" onPress={() => navigation.navigate('CreateList')} /> : null}
                        <View style={styles.secondaryRow}>
                            {token ? <CollectionButton label="List requests" accessibilityLabel={requestsLabel} badge={requestBadge}
                                styles={styles} style={styles.rowAction} onPress={() => navigation.navigate('ListRequests')} /> : null}
                            <CollectionButton label="Join with an invite" styles={styles} style={styles.rowAction} onPress={() => navigation.navigate('JoinList')} />
                        </View>
                        {token && notices.map(notice => (
                            <View key={notice.id} style={styles.card}>
                                <Text style={styles.muted}>A shared list was removed because its owner's account was deleted.</Text>
                                <CollectionButton label={dismissing === notice.id ? 'Dismissing…' : 'Dismiss'}
                                    styles={styles} onPress={() => dismissNotice(notice.id)} />
                            </View>
                        ))}
                        {token && noticeError ? <Text accessibilityRole="alert" style={styles.errorText}>{noticeError}</Text> : null}
                        {!token ? (
                            <View style={styles.card}>
                                <Text style={styles.muted}>Log in to create and view your lists.</Text>
                                <CollectionButton label="Log in" styles={styles} onPress={() => navigation.navigate('Main', { screen: 'Profile' })} />
                            </View>
                        ) : loading ? <ActivityIndicator color={styles.accent.color} accessibilityLabel="Loading lists" /> : error ? (
                            <View style={styles.card}>
                                <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
                                <CollectionButton label="Try again" styles={styles} onPress={() => setRetry(value => value + 1)} />
                            </View>
                        ) : null}
                    </View>
                }
                renderSectionHeader={({ section }) => (
                    <View style={styles.sectionHeader}>
                        <Text accessibilityRole="header" style={styles.sectionTitle}>{section.title}</Text>
                        <Text style={styles.count}>{section.data.length}</Text>
                    </View>
                )}
                renderItem={({ item, section }) => (
                    <CollectionRow title={item.name || 'Untitled list'} subtitle={item.description}
                        person={section.key === 'shared' && item.owner ? { username: item.owner, profilePic: item.ownerProfilePic, initials: item.ownerInitials } : undefined}
                        caption={[item.is_closed ? 'Closed' : item.is_adult ? '18+' : null, section.key === 'shared' && item.owner ? `By ${item.owner}` : null]
                            .filter(Boolean).join(' · ') || undefined}
                        styles={styles} onPress={() => navigation.navigate('ListDetail', { id: item.id })}
                        onActions={item.is_closed ? undefined : () => setActionList({ list: item, owned: section.key === 'owned' })} />
                )}
                renderSectionFooter={({ section }) => section.data.length === 0 ? (
                    <View style={styles.card}><Text style={styles.muted}>{section.empty}</Text></View>
                ) : null}
            />
            {token && actionList ? (
                <QuickActionModal title={actionName} action={actionList.owned ? 'Delete list' : 'Leave shared list'}
                    quickAction={actionList.list.needs_adult_confirmation ? undefined : {
                        label: actionList.list.membership?.pinned_at ? 'Unpin list' : 'Pin to Home', run: togglePin,
                    }}
                    question={actionList.owned ? deleteQuestion : `Leave ${actionName}?`}
                    detail={actionList.owned ? (giftCount === 0 ? "This list is empty. It will be removed for everyone."
                        : "This removes the list and all its gifts for everyone it was shared with.")
                        : "This removes the list from your account and releases any gifts you reserved on it."}
                    onClose={() => setActionList(undefined)} onConfirm={removeList} />
            ) : null}
        </SafeAreaView>
    );
};

export default ListsPage;
