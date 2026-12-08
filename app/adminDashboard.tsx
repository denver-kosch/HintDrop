import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AdminFeedback from '@/components/adminFeedback';
import AdminStrikes from '@/components/adminStrikes';
import AdminListSafety from '@/components/adminListSafety';
import ScreenHeading from '@/components/screenHeading';
import { useAppNavigation } from '@/hooks/appNav';
import { useToken } from '@/hooks/storeHooks';
import { clearAdminPath } from '@/services/adminPath';
import apiCall from '@/services/apiCall';
import { supabase } from '@/services/supabaseClient';
import { profilePhotoUrl } from '@/services/serverEndpoint';
import { useAdminStyles } from '@/styles';

type StaffRole = 'admin' | 'superadmin';
type Account = {
    id: number; username: string; email: string | null; profilePic?: string | null;
    signInPhoto?: string | null; initials?: string | null; created_at: string; role: StaffRole | 'user';
    suspended_at: string | null; suspended_until?: string | null;
};
type AccountFilter = 'all' | 'staff' | 'user' | StaffRole;
type AccountStatus = 'all' | 'active' | 'suspended';
type SuspensionTerm = '1-week' | '30-days' | 'indefinite';
type DeletionPreview = { username: string; ownedLists: number; sharedLists: number; memberships: number; reservations: number };
type ActivityEvent = {
    id: string; created_at: string; action: keyof typeof eventLabel;
    actor_user_id: number; target_user_id: number; actor_username: string | null; target_username: string | null;
};
type DeletionReview = {
    id: number; account: Account; reason: string; created_at: string;
    requested_by_user_id: number; requested_by_username: string | null;
};
type AdminTab = 'accounts' | 'listSafety' | 'feedback' | 'strikes' | 'requests' | 'activity';
type AdminStyles = ReturnType<typeof useAdminStyles>;
const roleLabel = { user: 'User', admin: 'Admin', superadmin: 'Superadmin' };
const eventLabel = { grant_admin: 'Granted admin access', revoke_admin: 'Removed admin access', delete_account: 'Deleted account',
    suspend_account: 'Suspended account', restore_account: 'Restored account',
    request_deletion: 'Requested deletion', dismiss_deletion_request: 'Dismissed deletion request' };
const filters: { key: AccountFilter; label: string }[] = [
    { key: 'all', label: 'All types' }, { key: 'user', label: 'Users' }, { key: 'staff', label: 'All staff' },
    { key: 'admin', label: 'Admins' }, { key: 'superadmin', label: 'Superadmins' },
];
const statusFilters: { key: AccountStatus; label: string }[] = [
    { key: 'all', label: 'Any status' }, { key: 'active', label: 'Active' }, { key: 'suspended', label: 'Suspended' },
];
const suspensionTerms: { key: SuspensionTerm; label: string; description: string }[] = [
    { key: '1-week', label: '1 week', description: 'for 1 week' },
    { key: '30-days', label: '30 days', description: 'for 30 days' },
    { key: 'indefinite', label: 'Indefinite', description: 'indefinitely' },
];
const isSuspended = (account: Account) => Boolean(account.suspended_at)
    && (!account.suspended_until || new Date(account.suspended_until).getTime() > Date.now());
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Try again.';
const accessDenied = (error: unknown) =>
    error instanceof Error && 'status' in error && (error.status === 401 || error.status === 403);
const showDate = (date: string) => new Date(date).toLocaleDateString(undefined, { dateStyle: 'medium' });

function AccountAvatar({ account, styles }: { account: Account; styles: AdminStyles }) {
    const [failedUris, setFailedUris] = useState<string[]>([]);
    const uploadedPhoto = account.profilePic ? profilePhotoUrl(account.profilePic) : undefined;
    const uri = [uploadedPhoto, account.signInPhoto].find(photo => photo && !failedUris.includes(photo));
    return (
        <View style={styles.accountAvatar} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {uri ? (
                <Image key={uri} source={{ uri }} style={styles.accountPhoto} onError={() => setFailedUris(previous => [...previous, uri])} />
            ) : (
                <Text style={styles.accountInitials}>{account.initials || account.username.slice(0, 2).toUpperCase()}</Text>
            )}
        </View>
    );
}

function AdminButton({ styles, label, accessibilityLabel, onPress, tone, selected, expanded, disabled = false, count = 0 }: {
    styles: AdminStyles; label: string; onPress: () => void; tone?: 'primary' | 'danger';
    accessibilityLabel?: string; selected?: boolean; expanded?: boolean; disabled?: boolean; count?: number;
}) {
    const button = tone === 'danger' ? styles.dangerButton : tone === 'primary' ? styles.primary : styles.button;
    const text = tone === 'danger' && disabled ? styles.dangerDisabledText : tone ? styles.primaryText : styles.buttonText;
    return (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={accessibilityLabel} accessibilityState={{ disabled, selected, expanded }}
            style={[button, count > 0 && styles.countButton, selected && styles.active, disabled && (tone === 'danger' ? styles.dangerDisabled : styles.disabled)]}
            onPress={onPress} disabled={disabled}>
            <Text style={[text, selected && styles.activeText]}>{label}</Text>
            {count > 0 ? <View style={styles.requestCount}><Text style={styles.requestCountText}>{count}</Text></View> : null}
        </TouchableOpacity>
    );
}

export default function AdminDashboard() {
    const navigation = useAppNavigation();
    const styles = useAdminStyles();
    const token = useToken();
    const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
    const wide = useWindowDimensions().width >= 960;
    const web = Platform.OS === 'web';
    const [role, setRole] = useState<StaffRole>();
    const [canDelete, setCanDelete] = useState(false);
    const [supportsSuspensionTerms, setSupportsSuspensionTerms] = useState(false);
    const [checking, setChecking] = useState(false);
    const [tab, setTab] = useState<AdminTab>('accounts');
    const [query, setQuery] = useState('');
    const [search, setSearch] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [filter, setFilter] = useState<AccountFilter>('all');
    const [status, setStatus] = useState<AccountStatus>('all');
    const filterCount = Number(filter !== 'all') + Number(supportsSuspensionTerms && status !== 'all');
    const accountTypes = supportsSuspensionTerms ? filters : filters.filter(item => item.key !== 'admin' && item.key !== 'superadmin');
    const [page, setPage] = useState(1);
    const [reload, setReload] = useState(0);
    const [hasNext, setHasNext] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [events, setEvents] = useState<ActivityEvent[]>([]);
    const [pendingCount, setPendingCount] = useState<number | null>(null);
    const [requests, setRequests] = useState<DeletionReview[]>([]);
    const [review, setReview] = useState<DeletionReview>();
    const [requestPending, setRequestPending] = useState<boolean | null>(null);
    const [requestReason, setRequestReason] = useState<string>();
    const [account, setAccount] = useState<Account>();
    const [choosingTerm, setChoosingTerm] = useState(false);
    const [preview, setPreview] = useState<DeletionPreview>();
    const [confirmUsername, setConfirmUsername] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const goHome = useCallback(() => {
        clearAdminPath();
        navigation.reset({ index: 0, routes: [{ name: 'Main', params: { screen: 'Home' } }] });
    }, [navigation]);

    useEffect(() => {
        if (!web) return;
        if (!supabase || !token) {
            goHome();
            return;
        }
        const controller = new AbortController();
        setChecking(true);
        setRole(undefined);
        setCanDelete(false);
        setSupportsSuspensionTerms(false);
        apiCall<{ role: StaffRole; canDelete: boolean; supportsSuspensionTerms?: boolean }>('admin/api/me', { signal: controller.signal }).then(data => {
            if (!controller.signal.aborted) {
                setRole(data.role);
                setCanDelete(data.canDelete);
                setSupportsSuspensionTerms(data.supportsSuspensionTerms === true);
                if (data.role !== 'superadmin') {
                    setTab(current => current === 'listSafety' || current === 'feedback' || current === 'strikes' ? current : 'accounts');
                    setAccount(undefined);
                    setPreview(undefined);
                    setReview(undefined);
                    setRequests([]);
                }
            }
        }).catch(error => {
            if (!controller.signal.aborted) {
                if (accessDenied(error)) {
                    goHome();
                    return;
                }
                setAccount(undefined);
                setPreview(undefined);
                setError(errorMessage(error));
            }
        }).finally(() => {
            if (!controller.signal.aborted) setChecking(false);
        });
        return () => controller.abort();
    }, [web, token, goHome]);

    useEffect(() => {
        if (!role || !token || tab === 'listSafety' || tab === 'feedback' || tab === 'strikes') return;
        const controller = new AbortController();
        const signal = controller.signal;
        setLoading(true);
        setLoadError('');
        const handleLoadError = (error: unknown) => {
            if (signal.aborted) return;
            if (accessDenied(error)) goHome();
            else setLoadError(errorMessage(error));
        };
        if (tab === 'activity' && role === 'superadmin') {
            apiCall<{ events: ActivityEvent[] }>('admin/api/activity', { signal })
                .then(data => { if (!signal.aborted) setEvents(data.events); })
                .catch(handleLoadError)
                .finally(() => { if (!signal.aborted) setLoading(false); });
        } else if (tab === 'requests' && role === 'superadmin') {
            apiCall<{ requests: DeletionReview[] }>('admin/api/deletion-requests', { signal })
                .then(data => { if (!signal.aborted) setRequests(data.requests); })
                .catch(handleLoadError)
                .finally(() => { if (!signal.aborted) setLoading(false); });
        } else {
            apiCall<{ accounts: Account[]; hasNext: boolean }>('admin/api/accounts', {
                signal, body: { q: search, role: filter, status, page },
            }).then(data => {
                if (!signal.aborted) {
                    setAccounts(data.accounts);
                    setHasNext(data.hasNext);
                }
            }).catch(handleLoadError)
                .finally(() => { if (!signal.aborted) setLoading(false); });
        }
        return () => controller.abort();
    }, [role, token, tab, search, filter, status, page, reload, goHome]);

    const requestTargetId = role === 'admin' && account?.role === 'user' ? account.id : undefined;

    useEffect(() => {
        if (!web || !token || (role !== 'superadmin' && !requestTargetId)) return;
        let request: AbortController | undefined;
        const syncRequests = () => {
            if (document.visibilityState === 'hidden') return;
            request?.abort();
            const controller = new AbortController();
            request = controller;
            if (role === 'superadmin') {
                apiCall<{ count: number }>('admin/api/deletion-requests/count', { signal: controller.signal })
                    .then(({ count }) => { if (!controller.signal.aborted) setPendingCount(count); })
                    .catch(() => {});
            } else {
                apiCall<{ pending: boolean }>('admin/api/accounts/' + requestTargetId + '/deletion-request', { signal: controller.signal })
                    .then(({ pending }) => { if (!controller.signal.aborted) setRequestPending(pending); })
                    .catch(() => {});
            }
        };
        syncRequests();
        const interval = window.setInterval(syncRequests, 30_000);
        window.addEventListener('focus', syncRequests);
        return () => {
            request?.abort();
            window.clearInterval(interval);
            window.removeEventListener('focus', syncRequests);
        };
    }, [web, token, role, requestTargetId, reload]);

    const refresh = () => setReload(value => value + 1);
    const selectAccount = (next?: Account) => {
        if (!wide && (next || account)) scroll.current?.scrollTo({ y: 0, animated: false });
        setAccount(next);
        setChoosingTerm(false);
        setReview(undefined);
        setRequestReason(undefined);
        setRequestPending(null);
        setPreview(undefined);
        setConfirmUsername('');
        setError('');
        setNotice('');
    };
    const searchAccounts = () => {
        if (query.trim().length === 1) return;
        selectAccount();
        setSearch(query.trim());
        setPage(1);
        refresh();
    };
    const updateRole = async () => {
        if (!account || role !== 'superadmin' || busy || account.role === 'superadmin') return;
        const next = account.role === 'admin' ? 'user' : 'admin';
        const action = next === 'admin' ? 'Grant admin access to ' : 'Remove admin access from ';
        if (!window.confirm(action + '@' + account.username + '?')) return;
        setBusy(true);
        setError('');
        setNotice('');
        setPreview(undefined);
        try {
            const result = await apiCall<{ role: 'user' | 'admin' }>(
                'admin/api/accounts/' + account.id + '/role', { method: 'PATCH', body: { role: next } },
            );
            setAccount({ ...account, role: result.role });
            setNotice('Updated @' + account.username + ' to ' + roleLabel[result.role] + '.');
            refresh();
        } catch (error) {
            setError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const accountSuspended = account ? isSuspended(account) : false;
    const canSuspend = account && supportsSuspensionTerms && !accountSuspended && (role === 'superadmin' && account.role !== 'superadmin'
        || role === 'admin' && account.role === 'user');
    const canRestore = account && accountSuspended && role === 'superadmin' && account.role !== 'superadmin';

    const changeSuspension = async (term?: typeof suspensionTerms[number]) => {
        const suspended = Boolean(term);
        if (!account || busy || (suspended ? !canSuspend : !canRestore)) return;
        const label = suspended ? 'Suspend' : 'Restore';
        const message = !suspended ? 'They will be able to use Kindwink again.'
            : account.role === 'admin' ? 'This removes admin access as well. Restoring the account will not give it back.'
            : 'They will lose access to Kindwink, but their lists and gifts will be kept.';
        const duration = term ? ' ' + term.description : '';
        if (!window.confirm(label + ' @' + account.username + duration + '? ' + message)) return;
        setBusy(true);
        setError('');
        setNotice('');
        setPreview(undefined);
        try {
            const result = await apiCall<Pick<Account, 'suspended_at' | 'suspended_until' | 'role'> & { adminRemoved: boolean }>(
                'admin/api/accounts/' + account.id + '/suspension', { method: 'PATCH', body: { suspended, term: term?.key } },
            );
            setAccount({ ...account, suspended_at: result.suspended_at, suspended_until: result.suspended_until, role: result.role });
            setChoosingTerm(false);
            setNotice((suspended ? 'Suspended @' : 'Restored @') + account.username + duration + '.'
                + (result.adminRemoved ? ' Admin access was removed.' : ''));
            refresh();
        } catch (error) {
            setError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const requestDeletion = async () => {
        if (!account || role !== 'admin' || busy || requestPending !== false || !requestReason?.trim()) return;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            await apiCall('admin/api/accounts/' + account.id + '/deletion-request', {
                method: 'POST', body: { reason: requestReason.trim() },
            });
            setRequestReason(undefined);
            setRequestPending(true);
            refresh();
            setNotice('Deletion requested for @' + account.username + '. The account has not changed.');
        } catch (error) {
            if (error instanceof Error && 'status' in error && error.status === 409) {
                setRequestReason(undefined);
                setRequestPending(true);
                refresh();
            } else {
                setError(errorMessage(error));
            }
        } finally {
            setBusy(false);
        }
    };

    const dismissReview = async () => {
        if (!review || role !== 'superadmin' || busy) return;
        if (!window.confirm('Dismiss the deletion request for @' + review.account.username + '? The account will not change.')) return;
        setBusy(true);
        setError('');
        try {
            await apiCall('admin/api/deletion-requests/' + review.id + '/dismiss', { method: 'POST' });
            selectAccount();
            setNotice('Deletion request dismissed. The account was not changed.');
            refresh();
        } catch (error) {
            setError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const reviewDeletion = async (target = account) => {
        if (!target || role !== 'superadmin' || busy) return;
        setBusy(true);
        setError('');
        setNotice('');
        setPreview(undefined);
        setConfirmUsername('');
        try {
            const result = await apiCall<{ impact: DeletionPreview }>('admin/api/accounts/' + target.id + '/deletion-preview');
            setPreview(result.impact);
        } catch (error) {
            setError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const deleteAccount = async () => {
        if (!account || !preview || !canDelete || role !== 'superadmin' || busy || confirmUsername !== preview.username) return;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            await apiCall('admin/api/accounts/' + account.id, { method: 'DELETE', body: { username: confirmUsername, reviewId: review?.id } });
            selectAccount();
            setNotice((review ? 'Request approved. Deleted @' : 'Deleted @') + preview.username + '.');
            refresh();
        } catch (error) {
            setError(errorMessage(error));
        } finally {
            setBusy(false);
        }
    };

    const tabButton = (next: AdminTab, label: string) => {
        const count = next === 'requests' ? pendingCount ?? 0 : 0;
        return <AdminButton styles={styles} label={label} count={count} selected={tab === next} disabled={busy}
            accessibilityLabel={count > 0 ? label + ', ' + count + ' pending' : undefined}
            onPress={() => { setTab(next); selectAccount(); }} />;
    };

    const accountDetails = account ? (
        <View style={[styles.card, wide && styles.sidebar]}>
            <View style={styles.headerRow}>
                <View style={styles.accountHeading}>
                    <AccountAvatar account={account} styles={styles} />
                    <Text accessibilityRole="header" style={[styles.title, styles.accountName]}>@{account.username}</Text>
                </View>
                <AdminButton styles={styles} label="Close details" disabled={busy} onPress={() => selectAccount()} />
            </View>
            <View style={styles.controls}>
                <Text style={styles.badge}>{roleLabel[account.role]}</Text>
                {accountSuspended ? <Text style={[styles.badge, styles.suspendedBadge]}>
                    {account.suspended_until ? 'Suspended until ' + new Date(account.suspended_until).toLocaleString(undefined,
                        { dateStyle: 'medium', timeStyle: 'short' }) : 'Suspended indefinitely'}
                </Text> : null}
            </View>
            {account.email ? <Text selectable style={styles.muted}>{account.email}</Text> : null}
            <Text style={styles.muted}>Joined {showDate(account.created_at)} · Account #{account.id}</Text>
            {review ? (
                <View style={styles.card}>
                    <Text style={styles.strong}>Requested by {review.requested_by_username
                        ? '@' + review.requested_by_username : 'Account #' + review.requested_by_user_id}</Text>
                    <Text selectable style={styles.text}>{review.reason}</Text>
                    <AdminButton styles={styles} label="Dismiss request" disabled={busy} onPress={dismissReview} />
                </View>
            ) : null}
            {canSuspend || canRestore || (role === 'superadmin' && account.role !== 'superadmin') || (role === 'admin' && account.role === 'user') ? (
                <View style={styles.controls}>
                    {canSuspend && !choosingTerm ? <AdminButton styles={styles} label="Suspend account"
                        disabled={busy} onPress={() => setChoosingTerm(true)} /> : null}
                    {canRestore ? <AdminButton styles={styles} label="Restore access"
                        disabled={busy} onPress={() => changeSuspension()} /> : null}
                    {role === 'superadmin' ? (
                        <>
                            <AdminButton styles={styles} label={account.role === 'admin' ? 'Remove admin' : 'Make admin'}
                                disabled={busy || accountSuspended} onPress={updateRole} />
                            {!preview ? <AdminButton styles={styles} label="Review deletion" disabled={busy} onPress={() => reviewDeletion()} /> : null}
                        </>
                    ) : role === 'admin' && account.role === 'user' && requestPending === false && requestReason === undefined ? (
                        <AdminButton styles={styles} label="Request deletion" disabled={busy}
                            onPress={() => { setRequestReason(''); setNotice(''); setError(''); }} />
                    ) : null}
                </View>
            ) : null}
            {!supportsSuspensionTerms && !accountSuspended && (role === 'superadmin' && account.role !== 'superadmin'
                || role === 'admin' && account.role === 'user') ? (
                <Text style={styles.muted}>Update the backend to use suspension terms.</Text>
            ) : null}
            {canSuspend && choosingTerm ? (
                <View style={styles.card}>
                    <Text accessibilityRole="header" style={styles.strong}>Suspension length</Text>
                    <Text style={styles.muted}>Timed suspensions end automatically. The superadmin can restore access early.</Text>
                    <View style={styles.controls}>
                        {suspensionTerms.map(term => <AdminButton key={term.key} styles={styles} label={term.label}
                            disabled={busy} onPress={() => changeSuspension(term)} />)}
                        <AdminButton styles={styles} label="Cancel" disabled={busy} onPress={() => setChoosingTerm(false)} />
                    </View>
                </View>
            ) : null}
            {role === 'admin' && account.role === 'user' && requestPending === true ? (
                <Text style={styles.muted}>This account already has a deletion request waiting for review.</Text>
            ) : null}
            {role === 'admin' && requestReason !== undefined && requestPending === false ? (
                <View style={styles.card}>
                    <Text style={styles.strong}>Why should this account be deleted?</Text>
                    <Text style={styles.muted}>Only the superadmin can review this request. Do not include passwords or other private information.</Text>
                    <TextInput accessibilityLabel="Reason for deletion" style={styles.input} value={requestReason}
                        onChangeText={setRequestReason} maxLength={500} multiline editable={!busy} />
                    <View style={styles.controls}>
                        <AdminButton styles={styles} label="Cancel" disabled={busy} onPress={() => { setRequestReason(undefined); setError(''); }} />
                        <AdminButton styles={styles} label="Send request" tone="primary"
                            disabled={busy || !requestReason.trim()} onPress={requestDeletion} />
                    </View>
                </View>
            ) : null}
            {role === 'superadmin' && preview ? (
                <View style={styles.dangerPanel}>
                    <Text accessibilityRole="header" style={styles.strong}>Permanent deletion</Text>
                    <View style={styles.metrics}>
                        {[
                            ['Owned lists', preview.ownedLists],
                            ['Shared with others', preview.sharedLists],
                            ['Other lists joined', preview.memberships],
                            ['Reservations', preview.reservations],
                        ].map(([label, count]) => (
                            <View key={label} style={styles.metric}>
                                <Text style={styles.strong}>{count}</Text>
                                <Text style={styles.muted}>{label}</Text>
                            </View>
                        ))}
                    </View>
                    {!canDelete ? <Text style={styles.dangerText}>Permanent deletion is not configured on this server.</Text>
                        : account.role === 'admin' ? <Text style={styles.dangerText}>Remove admin access before deleting this account.</Text>
                        : (
                            <>
                                <Text style={styles.dangerText}>This permanently removes the account and its owned lists and gifts for everyone. Members of those lists will see a removal notice.</Text>
                                <Text style={styles.strong}>Type {preview.username} to confirm.</Text>
                                <TextInput accessibilityLabel="Full username to confirm deletion" style={styles.input}
                                    value={confirmUsername} onChangeText={setConfirmUsername} editable={!busy}
                                    autoCapitalize="none" autoCorrect={false} />
                            </>
                        )}
                    <View style={styles.controls}>
                        <AdminButton styles={styles} label="Cancel" disabled={busy} onPress={() => { setPreview(undefined); setConfirmUsername(''); setError(''); }} />
                        {canDelete && account.role === 'user' ? (
                            <AdminButton styles={styles} tone="danger" label={busy ? 'Deleting…' : review ? 'Approve and delete account' : 'Permanently delete account'}
                                disabled={busy || confirmUsername !== preview.username} onPress={deleteAccount} />
                        ) : null}
                            </View>
                        </View>
            ) : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
        </View>
    ) : null;

    const pageStatus = loading ? <ActivityIndicator accessibilityLabel="Loading dashboard" />
        : loadError ? (
            <View style={styles.controls}>
                <Text accessibilityRole="alert" style={styles.error}>{loadError}</Text>
                <AdminButton styles={styles} label="Try again" onPress={refresh} />
            </View>
        ) : null;

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView ref={scroll} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <View style={styles.body}>
                    <View style={styles.headerRow}>
                        <View style={styles.heading}>
                            <ScreenHeading title="Kindwink Admin" glyph="user" subtitle={role ? roleLabel[role] + ' workspace' : 'Staff access only'} />
                        </View>
                        {web ? <AdminButton styles={styles} label="Back to Kindwink" onPress={goHome} /> : null}
                    </View>
                    {!account && error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                    {!account && notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
                    {!web || !supabase || !token ? null
                        : checking ? <ActivityIndicator accessibilityLabel="Checking staff access" /> : role ? (
                            <>
                                <View style={styles.tabs}>
                                    {tabButton('accounts', 'Accounts')}
                                    {tabButton('listSafety', 'List safety')}
                                    {tabButton('feedback', 'Feedback')}
                                    {tabButton('strikes', 'Strikes')}
                                    {role === 'superadmin' ? <>{tabButton('requests', 'Requests')}{tabButton('activity', 'Activity')}</> : null}
                                </View>
                                {tab === 'strikes' ? <AdminStrikes superadmin={role === 'superadmin'} />
                                    : tab === 'feedback' ? <AdminFeedback onAccessDenied={goHome} />
                                    : tab === 'listSafety' ? <AdminListSafety superadmin={role === 'superadmin'} /> : tab === 'activity' && role === 'superadmin' ? (
                                    <View style={styles.card}>
                                        <View style={styles.headerRow}>
                                            <Text accessibilityRole="header" style={styles.title}>Recent admin activity</Text>
                                            <AdminButton styles={styles} label="Refresh" disabled={loading} onPress={refresh} />
                                        </View>
                                        {pageStatus ?? (events.length ? events.map(event => (
                                            <View key={event.id} style={styles.row}>
                                                <View style={styles.rowCopy}>
                                                    <Text style={styles.strong}>{eventLabel[event.action]}: {event.target_username ? '@' + event.target_username : 'Account #' + event.target_user_id}</Text>
                                                    <Text style={styles.muted}>By {event.actor_username ? '@' + event.actor_username : 'Account #' + event.actor_user_id}</Text>
                                                </View>
                                                <Text style={styles.muted}>{new Date(event.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</Text>
                                            </View>
                                        )) : <Text style={styles.muted}>No admin actions recorded yet.</Text>)}
                                    </View>
                                ) : tab === 'requests' && role === 'superadmin' ? (
                                    <View style={wide ? styles.sectionRow : undefined}>
                                        {!wide && accountDetails ? accountDetails : (
                                            <View style={[styles.card, wide && styles.directory]}>
                                                <View style={styles.headerRow}>
                                                    <Text accessibilityRole="header" style={styles.title}>Deletion requests</Text>
                                                    <AdminButton styles={styles} label="Refresh" disabled={loading || busy} onPress={refresh} />
                                                </View>
                                                {pageStatus ?? (requests.length ? requests.map(item => (
                                                    <View key={item.id} style={styles.row}>
                                                        <AccountAvatar account={item.account} styles={styles} />
                                                        <View style={styles.rowCopy}>
                                                            <Text style={styles.strong}>@{item.account.username}</Text>
                                                            <Text style={styles.muted}>{showDate(item.created_at)} · {item.requested_by_username
                                                                ? '@' + item.requested_by_username : 'Account #' + item.requested_by_user_id}</Text>
                                                        </View>
                                                        <AdminButton styles={styles} label="Review request" selected={review?.id === item.id}
                                                            disabled={busy} onPress={() => {
                                                                selectAccount(item.account);
                                                                setReview(item);
                                                                void reviewDeletion(item.account);
                                                            }} />
                                                    </View>
                                                )) : <Text style={styles.muted}>No deletion requests waiting for review.</Text>)}
                                            </View>
                                        )}
                                        {wide && accountDetails}
                                    </View>
                                ) : (
                                    <View style={wide ? styles.sectionRow : undefined}>
                                        {!wide && accountDetails ? accountDetails : (
                                            <View style={[styles.card, wide && styles.directory]}>
                                                <View style={styles.headerRow}>
                                                    <Text accessibilityRole="header" style={styles.title}>Account directory</Text>
                                                    <AdminButton styles={styles} label="Refresh users" disabled={loading || busy} onPress={refresh} />
                                                </View>
                                                <View style={styles.controls}>
                                                    <TextInput accessibilityLabel="Account search" style={[styles.input, styles.searchInput]} value={query}
                                                        placeholder={role === 'superadmin' ? 'Username or email' : 'Username'}
                                                        maxLength={120} autoCapitalize="none" autoCorrect={false}
                                                        onChangeText={setQuery} onSubmitEditing={searchAccounts} />
                                                    <AdminButton styles={styles} label="Search" tone="primary"
                                                        disabled={busy || query.trim().length === 1} onPress={searchAccounts} />
                                                    {query || search ? <AdminButton styles={styles} label="Clear" disabled={busy}
                                                        onPress={() => { selectAccount(); setQuery(''); setSearch(''); setPage(1); }} /> : null}
                                                    <AdminButton styles={styles} label="Filters" count={filterCount}
                                                        accessibilityLabel={filterCount ? 'Filters, ' + filterCount + ' applied' : 'Filters'}
                                                        expanded={showFilters} onPress={() => setShowFilters(value => !value)} />
                                                </View>
                                                {showFilters ? (
                                                    <View style={styles.accountFilterRow}>
                                                        <View style={styles.accountFilterGroup}>
                                                            <Text style={styles.strong}>Account type</Text>
                                                            <View style={styles.controls}>
                                                                {accountTypes.map(item => <AdminButton key={item.key} styles={styles} label={item.label}
                                                                    selected={filter === item.key} disabled={busy}
                                                                    onPress={() => { selectAccount(); setFilter(item.key); setPage(1); }} />)}
                                                            </View>
                                                        </View>
                                                        {supportsSuspensionTerms ? (
                                                            <View style={styles.accountFilterGroup}>
                                                                <Text style={styles.strong}>Account status</Text>
                                                                <View style={styles.controls}>
                                                                    {statusFilters.map(item => <AdminButton key={item.key} styles={styles} label={item.label}
                                                                        selected={status === item.key} disabled={busy}
                                                                        onPress={() => { selectAccount(); setStatus(item.key); setPage(1); }} />)}
                                                                </View>
                                                            </View>
                                                        ) : null}
                                                    </View>
                                                ) : null}
                                                <Text style={styles.muted}>{search ? 'Results for “' + search + '”' : 'Newest accounts first'}</Text>
                                                {pageStatus ?? (accounts.length ? accounts.map(item => (
                                                    <View key={item.id} style={styles.row}>
                                                        <AccountAvatar account={item} styles={styles} />
                                                        <View style={styles.rowCopy}>
                                                            <Text style={styles.strong}>@{item.username}</Text>
                                                            {item.email ? <Text style={styles.muted}>{item.email}</Text> : null}
                                                            <View style={styles.controls}>
                                                                <Text style={styles.badge}>{roleLabel[item.role]}</Text>
                                                                {isSuspended(item) ? <Text style={[styles.badge, styles.suspendedBadge]}>Suspended</Text> : null}
                                                            </View>
                                                        </View>
                                                        <AdminButton styles={styles} label={role === 'superadmin' ? 'Manage' : 'View'}
                                                            accessibilityLabel={'Open account @' + item.username} disabled={busy}
                                                            selected={account?.id === item.id} onPress={() => selectAccount(item)} />
                                                    </View>
                                                )) : <Text style={styles.muted}>No matching accounts.</Text>)}
                                                {page > 1 || hasNext ? (
                                                    <View style={styles.controls}>
                                                        <AdminButton styles={styles} label="Previous" disabled={page === 1 || loading || busy}
                                                            onPress={() => { selectAccount(); setPage(page - 1); }} />
                                                        <Text style={styles.muted}>Page {page}</Text>
                                                        <AdminButton styles={styles} label="Next" disabled={!hasNext || loading || busy}
                                                            onPress={() => { selectAccount(); setPage(page + 1); }} />
                                                    </View>
                                                ) : null}
                                            </View>
                                        )}
                                        {wide && accountDetails}
                                    </View>
                                )}
                            </>
                        ) : null}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}
