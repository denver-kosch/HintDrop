import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CollectionBack, CollectionButton, PersonAvatar } from '@/components/collectionControls';
import ListModalFrame from '@/components/modals/listModalFrame';
import ScreenHeading from '@/components/screenHeading';
import { useAppNavigation } from '@/hooks/appNav';
import apiCall from '@/services/apiCall';
import { useListModalStyles, useListStyles } from '@/styles';

type Request = { id: number; username: string; name: string | null; adult: boolean; profilePic?: string | null; initials?: string | null };
type Decision = 'accept' | 'decline' | 'block' | 'report';
const reasons = { spam: 'Spam or scam', harassment: 'Harassment', other: 'Something else' };
type Reason = keyof typeof reasons;

export default function ListRequestsPage() {
    const styles = useListStyles();
    const modalStyles = useListModalStyles();
    const navigation = useAppNavigation();
    const [requests, setRequests] = useState<Request[]>([]);
    const [enabled, setEnabled] = useState(true);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [reload, setReload] = useState(0);
    const [busy, setBusy] = useState(false);
    const [selected, setSelected] = useState<{ request: Request; action: 'report' | 'block' }>();
    const [reason, setReason] = useState<Reason>();
    const [details, setDetails] = useState('');
    const saving = useRef(false);

    useFocusEffect(useCallback(() => {
        const controller = new AbortController();
        setLoading(true);
        setLoadError('');
        apiCall<{ enabled: boolean; requests: Request[] }>('users/me/list-requests', { signal: controller.signal })
            .then(result => {
                if (controller.signal.aborted) return;
                setRequests(result.requests);
                setEnabled(result.enabled);
            })
            .catch(() => { if (!controller.signal.aborted) setLoadError("Couldn't load list requests."); })
            .finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [reload]));

    const changeSetting = async (value: boolean) => {
        if (saving.current) return;
        saving.current = true;
        setBusy(true);
        setError('');
        try {
            await apiCall('users/me/list-requests', { method: 'PATCH', body: { enabled: value } });
            setEnabled(value);
        } catch {
            setError("Couldn't save that setting. Try again.");
        } finally {
            saving.current = false;
            setBusy(false);
        }
    };

    const respond = async (request: Request, decision: Decision) => {
        if (saving.current) return;
        saving.current = true;
        setBusy(true);
        setNotice('');
        setError('');
        try {
            const result = await apiCall<{ listId?: number }>(`users/me/list-requests/${request.id}`, {
                method: 'PATCH', body: decision === 'report' ? { decision, reason, details: details.trim() } : { decision },
            });
            setRequests(items => items.filter(item => decision === 'block' ? item.username !== request.username : item.id !== request.id));
            setSelected(undefined);
            if (decision === 'accept' && result.listId) navigation.navigate('ListDetail', { id: result.listId });
            else setNotice(decision === 'report' ? 'Report sent. The request was declined.'
                : decision === 'block' ? 'User blocked.' : 'Request declined.');
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't update this request.");
        } finally {
            saving.current = false;
            setBusy(false);
        }
    };

    const openAction = (request: Request, action: 'report' | 'block') => {
        setError('');
        setReason(undefined);
        setDetails('');
        setSelected({ request, action });
    };
    const closeAction = () => {
        if (saving.current) return;
        setError('');
        setSelected(undefined);
    };
    const canReport = Boolean(reason && (reason !== 'other' || details.trim()));

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <ScrollView style={styles.container} contentContainerStyle={[styles.content, styles.stack]}>
                <View style={styles.actions}>
                    <CollectionBack label="Back to lists" styles={styles} onPress={() => navigation.goBack()} />
                    <ScreenHeading title="List requests" glyph="list" subtitle="A list won't be added unless you accept." />
                </View>
                {loading ? <ActivityIndicator accessibilityLabel="Loading list requests" color={styles.accent.color} /> : loadError ? (
                    <View style={styles.card}>
                        <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text>
                        <CollectionButton label="Try again" styles={styles} onPress={() => setReload(value => value + 1)} />
                    </View>
                ) : <>
                    <View style={[styles.card, styles.personRow]}>
                        <View style={styles.cardContent}>
                            <Text style={styles.cardTitle}>Allow username requests</Text>
                            <Text style={styles.muted}>You can still join from an invite link when this is off.</Text>
                        </View>
                        <Switch accessibilityLabel="Allow username requests" disabled={busy} value={enabled} onValueChange={changeSetting} />
                    </View>
                    {!selected && error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
                    {notice ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{notice}</Text> : null}
                    {!requests.length ? <View style={styles.card}><Text style={styles.muted}>No pending requests.</Text></View> : null}
                    {requests.map(request => (
                        <View key={request.id} style={styles.card}>
                            <View style={styles.personRow}>
                                <PersonAvatar person={request} styles={styles} />
                                <View style={styles.cardContent}>
                                    <Text style={styles.cardTitle}>{request.adult ? '18+ list' : request.name || 'Shared wishlist'}</Text>
                                    <Text style={styles.muted}>Request from @{request.username}</Text>
                                </View>
                            </View>
                            <View style={styles.secondaryRow}>
                                <CollectionButton label="Accept" styles={styles} style={styles.rowAction} tone="primary" disabled={busy} onPress={() => respond(request, 'accept')} />
                                <CollectionButton label="Decline" styles={styles} style={styles.rowAction} disabled={busy} onPress={() => respond(request, 'decline')} />
                            </View>
                            <View style={styles.secondaryRow}>
                                <CollectionButton label="Block sender" styles={styles} tone="quietDanger" disabled={busy} onPress={() => openAction(request, 'block')} />
                                <CollectionButton label="Report sender" styles={styles} tone="quietDanger" disabled={busy} onPress={() => openAction(request, 'report')} />
                            </View>
                        </View>
                    ))}
                </>}
            </ScrollView>
            {selected ? (
                <ListModalFrame title={`${selected.action === 'block' ? 'Block' : 'Report'} @${selected.request.username}`}
                    subtitle={selected.action === 'block' ? 'This also removes access to lists you already share with each other.'
                        : 'Only HintDrop staff can see your report. This also declines the request.'}
                    onClose={closeAction}>
                    {selected.action === 'report' ? <>
                        {Object.entries(reasons).map(([key, label]) => (
                            <CollectionButton key={key} label={label} styles={styles} tone={reason === key ? 'primary' : 'secondary'}
                                disabled={busy} onPress={() => setReason(key as Reason)} />
                        ))}
                        <Text style={modalStyles.hint}>{reason === 'other' ? 'Add a short note.' : 'Details (optional)'}</Text>
                        <TextInput accessibilityLabel="Report details" style={[modalStyles.input, modalStyles.multiline]}
                            multiline maxLength={500} editable={!busy} value={details} onChangeText={setDetails} />
                    </> : null}
                    {error ? <Text accessibilityRole="alert" style={modalStyles.errorText}>{error}</Text> : null}
                    <CollectionButton label={busy ? 'Saving…' : selected.action === 'report' ? 'Send report' : 'Block sender'}
                        styles={styles} tone="danger" disabled={busy || (selected.action === 'report' && !canReport)}
                        onPress={() => respond(selected.request, selected.action)} />
                    <CollectionButton label="Cancel" styles={styles} disabled={busy} onPress={closeAction} />
                </ListModalFrame>
            ) : null}
        </SafeAreaView>
    );
}
