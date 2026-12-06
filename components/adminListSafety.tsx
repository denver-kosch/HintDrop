import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { formatGiftPrice } from '@/components/collectionControls';
import AdminListReports, { type ListReport } from '@/components/adminListReports';
import AdminUserReports from '@/components/adminUserReports';
import AdminListAppeals, { type ListAppeal } from '@/components/adminListAppeals';
import { listReportReasons } from '@/services/listReportReasons';
import apiCall from '@/services/apiCall';
import { useAdminStyles } from '@/styles';

type ReviewList = { id: number; name: string; owner: string; adult_by_owner: boolean; adult_by_staff: boolean; closed?: boolean };
type ReviewGift = {
    id: number; name: string; description: string | null; price: string | null;
    quantity: number; url: string | null; has_image: boolean;
};
type ReviewContents = { list: { id: number; name: string; description: string | null; closed?: boolean }; gifts: ReviewGift[]; hasNext: boolean };
type AdminStyles = ReturnType<typeof useAdminStyles>;

function ReviewButton({ styles, children, onPress, disabled = false }: {
    styles: AdminStyles; children: string; onPress: () => void; disabled?: boolean;
}) {
    return (
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
            style={[styles.button, disabled && styles.disabled]} onPress={onPress}>
            <Text style={styles.buttonText}>{children}</Text>
        </TouchableOpacity>
    );
}

function ReviewPhoto({ listId, reportId, appealId, gift, styles }: { listId: number; reportId?: number; appealId?: number; gift: ReviewGift; styles: AdminStyles }) {
    const [show, setShow] = useState(false);
    const [photo, setPhoto] = useState<string>();
    const [error, setError] = useState('');

    useEffect(() => {
        if (!show) return;
        const controller = new AbortController();
        let objectUrl: string | undefined;
        apiCall<Blob>(`admin/api/lists/${listId}/contents/${gift.id}/photo`, {
            signal: controller.signal, body: { reportId, appealId }, responseType: 'blob',
        }).then(blob => {
            if (controller.signal.aborted) return;
            objectUrl = URL.createObjectURL(blob);
            setPhoto(objectUrl);
        }).catch(() => {
            if (!controller.signal.aborted) setError('Could not load this gift photo.');
        });
        return () => {
            controller.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [show, listId, reportId, appealId, gift.id]);

    return (
        <>
            <ReviewButton styles={styles} onPress={() => { setPhoto(undefined); setError(''); setShow(value => !value); }}>
                {show ? 'Hide photo' : 'Show photo'}
            </ReviewButton>
            {show && (photo ? <Image source={{ uri: photo }} style={styles.reviewPhoto} resizeMode="contain"
                accessibilityLabel={'Photo for ' + gift.name} />
                : error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                    : <ActivityIndicator accessibilityLabel="Loading gift photo" />)}
        </>
    );
}

export default function AdminListSafety({ superadmin }: { superadmin: boolean }) {
    const styles = useAdminStyles();
    const [query, setQuery] = useState('');
    const [lists, setLists] = useState<ReviewList[]>([]);
    const [searched, setSearched] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [selected, setSelected] = useState<ReviewList>();
    const [report, setReport] = useState<ListReport>();
    const [appeal, setAppeal] = useState<ListAppeal>();
    const [contents, setContents] = useState<ReviewContents>();
    const [page, setPage] = useState(1);
    const [retry, setRetry] = useState(0);
    const [reviewError, setReviewError] = useState('');
    const selectedId = selected?.id;
    const reportId = report?.id;
    const appealId = appeal?.id;
    const closed = contents?.list.closed ?? selected?.closed;

    useEffect(() => {
        if (!selectedId) return;
        const controller = new AbortController();
        setContents(undefined);
        setReviewError('');
        apiCall<ReviewContents>(`admin/api/lists/${selectedId}/contents`, {
            signal: controller.signal, body: { page, reportId, appealId },
        }).then(data => { if (!controller.signal.aborted) setContents(data); })
            .catch(err => {
                if (!controller.signal.aborted) setReviewError(err instanceof Error ? err.message : 'Could not open this list.');
            });
        return () => controller.abort();
    }, [selectedId, page, retry, reportId, appealId]);

    const search = async () => {
        if (busy || !query.trim()) return;
        setBusy(true);
        setError('');
        setNotice('');
        setLists([]);
        setSearched(false);
        try {
            const { lists } = await apiCall<{ lists: ReviewList[] }>('admin/api/lists', { body: { q: query.trim() } });
            setLists(lists);
            setSearched(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not find lists.');
        } finally {
            setBusy(false);
        }
    };

    const openReview = (list: ReviewList, pendingReport?: ListReport, pendingAppeal?: ListAppeal) => {
        setContents(undefined);
        setReviewError('');
        setError('');
        setNotice('');
        setPage(1);
        setSelected(list);
        setReport(pendingReport);
        setAppeal(pendingAppeal);
    };

    const closeReview = () => {
        setSelected(undefined);
        setReport(undefined);
        setAppeal(undefined);
        setContents(undefined);
        setError('');
        setNotice('');
    };

    const decide = async (decision: 'close_list' | 'dismiss' | 'confirm_violation' | 'reopen' | 'uphold') => {
        if (busy || (!report && !appeal)) return;
        if (decision === 'close_list' && !window.confirm('Resolve this report as closed? Closing hides the list from recipients and may record a strike if this is a new incident.')) return;
        if (decision === 'confirm_violation' && !window.confirm('Confirm this violation? The list will stay open. A new incident will count as one strike.')) return;
        if (decision === 'reopen' && !window.confirm('Reopen this list? People who still have shared access will be able to see it again.')) return;
        setBusy(true);
        setError('');
        try {
            const path = report ? `admin/api/list-reports/${report.id}` : `admin/api/list-appeals/${appeal?.id}`;
            await apiCall(path, { method: 'PATCH', body: { decision } });
            if (selected && (decision === 'close_list' || decision === 'reopen')) {
                setLists(current => current.map(list => list.id === selected.id ? { ...list, closed: decision === 'close_list' } : list));
            }
            closeReview();
            setNotice({
                close_list: 'List closed. The reporter will see an update on Home.',
                dismiss: 'Report dismissed. The reporter will see an update on Home.',
                confirm_violation: 'Violation confirmed. The list is still open.',
                reopen: 'Appeal approved. The list is open again.',
                uphold: 'Appeal denied. The list stays closed.',
            }[decision]);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save the decision.');
        } finally {
            setBusy(false);
        }
    };

    const toggleFlag = async (list: ReviewList) => {
        if (busy) return;
        const flagged = !list.adult_by_staff;
        if (!window.confirm((flagged ? 'Mark' : 'Remove the staff 18+ flag from') + ' list #' + list.id
            + (flagged ? ' as 18+?' : '? Any owner flag will stay in place.'))) return;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const context = reportId ? '?reportId=' + reportId : appealId ? '?appealId=' + appealId : '';
            const result = await apiCall<{ adult_by_staff: boolean }>('admin/api/lists/' + list.id + '/adult' + context,
                { method: 'PATCH', body: { flagged } });
            setLists(previous => previous.map(item => item.id === list.id ? { ...item, ...result } : item));
            setSelected(previous => previous?.id === list.id ? { ...previous, ...result } : previous);
            setNotice(result.adult_by_staff ? 'Added staff 18+ flag.' : 'Removed staff 18+ flag.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not change the 18+ flag.');
        } finally {
            setBusy(false);
        }
    };
    const flagButton = (list: ReviewList) => (
        <ReviewButton styles={styles} disabled={busy} onPress={() => toggleFlag(list)}>
            {list.adult_by_staff ? 'Remove staff flag' : 'Flag 18+'}
        </ReviewButton>
    );
    const flagLabel = (list: ReviewList) => list.adult_by_owner || list.adult_by_staff ? (
        <Text style={styles.badge}>18+ · {list.adult_by_owner && list.adult_by_staff ? 'Owner and staff' : list.adult_by_owner ? 'Owner flag' : 'Staff flag'}</Text>
    ) : null;

    return (
        <View style={styles.card}>
            {selected ? (
                <>
                    <View style={styles.headerRow}>
                        <Text accessibilityRole="header" style={styles.title}>Review list contents</Text>
                        <ReviewButton styles={styles} disabled={busy} onPress={closeReview}>
                            {report ? 'Back to reports' : appeal ? 'Back to appeals' : 'Back to results'}
                        </ReviewButton>
                    </View>
                    <Text style={styles.strong}>{contents?.list.name ?? selected.name}</Text>
                    <Text style={styles.muted}>List #{selected.id} · @{selected.owner}</Text>
                    {flagLabel(selected)}
                    {closed ? <Text style={styles.badge}>Closed</Text> : null}
                    {!selected.adult_by_owner && (!closed || appeal) ? flagButton(selected) : null}
                    {report ? (
                        <View style={styles.reviewGift}>
                            <Text accessibilityRole="header" style={styles.strong}>Report: {listReportReasons[report.reason]}</Text>
                            {report.details ? <Text selectable style={styles.text}>{report.details}</Text> : null}
                            <Text style={styles.muted}>The reporter will get an in-app update. Closing keeps the list and gifts but hides them from recipients.</Text>
                            <View style={styles.controls}>
                                <ReviewButton styles={styles} disabled={busy || !contents} onPress={() => decide('dismiss')}>Dismiss report</ReviewButton>
                                {!closed ? <ReviewButton styles={styles} disabled={busy || !contents}
                                    onPress={() => decide('confirm_violation')}>Confirm violation without closing</ReviewButton> : null}
                                <ReviewButton styles={styles} disabled={busy || !contents} onPress={() => decide('close_list')}>
                                    {closed ? 'Resolve as list closed' : 'Close list'}
                                </ReviewButton>
                            </View>
                        </View>
                    ) : null}
                    {appeal ? (
                        <View style={styles.reviewGift}>
                            <Text accessibilityRole="header" style={styles.strong}>Owner’s appeal</Text>
                            <Text selectable style={styles.text}>{appeal.note}</Text>
                            <View style={styles.controls}>
                                <ReviewButton styles={styles} disabled={busy || !contents} onPress={() => decide('uphold')}>Keep closed</ReviewButton>
                                <ReviewButton styles={styles} disabled={busy || !contents} onPress={() => decide('reopen')}>Reopen list</ReviewButton>
                            </View>
                        </View>
                    ) : null}
                    {reviewError ? (
                        <View style={styles.controls}>
                            <Text accessibilityRole="alert" style={styles.error}>{reviewError}</Text>
                            <ReviewButton styles={styles} onPress={() => setRetry(value => value + 1)}>Try again</ReviewButton>
                        </View>
                    ) : !contents ? <ActivityIndicator accessibilityLabel="Loading list contents" /> : (
                        <>
                            {contents.list.description ? <Text selectable style={styles.text}>{contents.list.description}</Text> : null}
                            <Text accessibilityRole="header" style={styles.strong}>Gifts</Text>
                            {contents.gifts.length === 0 ? <Text style={styles.muted}>No gifts on this list.</Text> : null}
                            {contents.gifts.map(gift => (
                                <View key={gift.id} style={styles.reviewGift}>
                                    <Text style={styles.strong}>{gift.name}</Text>
                                    <Text style={styles.muted}>{[formatGiftPrice(gift.price), 'Qty ' + gift.quantity].filter(Boolean).join(' · ')}</Text>
                                    {gift.description ? <Text selectable style={styles.text}>{gift.description}</Text> : null}
                                    {gift.url ? <Text selectable style={styles.muted}>{gift.url}</Text> : null}
                                    {gift.has_image ? <ReviewPhoto listId={selected.id} reportId={reportId} appealId={appealId} gift={gift} styles={styles} /> : null}
                                </View>
                            ))}
                            {page > 1 || contents.hasNext ? (
                                <View style={styles.controls}>
                                    <ReviewButton styles={styles} disabled={page === 1} onPress={() => setPage(value => value - 1)}>Previous</ReviewButton>
                                    <Text style={styles.muted}>Page {page}</Text>
                                    <ReviewButton styles={styles} disabled={!contents.hasNext} onPress={() => setPage(value => value + 1)}>Next</ReviewButton>
                                </View>
                            ) : null}
                        </>
                    )}
                </>
            ) : (
                <>
                    <Text accessibilityRole="header" style={styles.title}>List safety</Text>
                    <AdminListReports onOpen={item => openReview({ ...item, id: item.list_id }, item)} />
                    <AdminUserReports />
                    <AdminListAppeals onOpen={item => openReview({ ...item, id: item.list_id }, undefined, item)} />
                    <Text style={styles.muted}>Find a list by its ID or the owner's exact username. Staff and owner flags are separate.</Text>
                    {!superadmin ? <Text style={styles.muted}>You can review shared lists and those with a pending report or appeal you’re eligible to review.</Text> : null}
                    <View style={styles.controls}>
                        <TextInput accessibilityLabel="Find a list by ID or owner" value={query} onChangeText={setQuery}
                            onSubmitEditing={search} maxLength={33} autoCapitalize="none" autoCorrect={false}
                            style={[styles.input, styles.searchInput]} />
                        <TouchableOpacity accessibilityRole="button" style={[styles.primary, (busy || !query.trim()) && styles.disabled]}
                            disabled={busy || !query.trim()} onPress={search}>
                            <Text style={styles.primaryText}>Find lists</Text>
                        </TouchableOpacity>
                    </View>
                    {searched && !lists.length ? <Text style={styles.muted}>No matching lists available for review.</Text> : null}
                    {lists.map(list => (
                        <View key={list.id} style={styles.row}>
                            <View style={styles.rowCopy}>
                                <Text style={styles.strong}>{list.name}</Text>
                                <Text style={styles.muted}>List #{list.id} · @{list.owner}</Text>
                                {flagLabel(list)}
                            </View>
                            <ReviewButton styles={styles} disabled={busy} onPress={() => openReview(list)}>Review contents</ReviewButton>
                        </View>
                    ))}
                </>
            )}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
        </View>
    );
}
