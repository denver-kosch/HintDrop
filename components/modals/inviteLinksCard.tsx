import { useEffect, useState } from 'react';
import { Platform, Share, Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import apiCall from '@/services/apiCall';
import { makeInviteLink } from '@/services/inviteLinks';
import { useListModalStyles } from '@/styles';

type Invite = { id: number; expiresAt: string };

export default function InviteLinksCard({ listId, allowed }: { listId: number; allowed: boolean }) {
    const styles = useListModalStyles();
    const [invites, setInvites] = useState<Invite[]>([]);
    const [link, setLink] = useState<{ id: number; url: string }>();
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const endpoint = 'lists/' + listId + '/invites';

    useEffect(() => {
        const controller = new AbortController();
        apiCall<{ invites: Invite[] }>(endpoint, { signal: controller.signal })
            .then(({ invites }) => { if (!controller.signal.aborted) setInvites(invites); })
            .catch(() => { if (!controller.signal.aborted) setError("Couldn't check for active invite links."); });
        return () => controller.abort();
    }, [endpoint, retry]);

    const createLink = async () => {
        if (busy) return;
        setBusy(true);
        setError('');
        setStatus('');
        try {
            const { invite, token } = await apiCall<{ invite: Invite; token: string }>(endpoint, { method: 'POST' });
            setInvites(current => [invite, ...current]);
            setLink({ id: invite.id, url: makeInviteLink(token) });
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't create an invite.");
        } finally {
            setBusy(false);
        }
    };

    const revokeLink = async (id: number) => {
        if (busy) return;
        setBusy(true);
        setError('');
        setStatus('');
        try {
            await apiCall(endpoint + '/' + id, { method: 'DELETE' });
            setInvites(current => current.filter(invite => invite.id !== id));
            if (link?.id === id) setLink(undefined);
            setStatus('Invite link revoked.');
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't revoke this invite.");
            setRetry(value => value + 1);
        } finally {
            setBusy(false);
        }
    };

    const copyLink = async () => {
        if (!link) return;
        try {
            const copied = await Clipboard.setStringAsync(link.url);
            setStatus(copied ? 'Invite link copied.' : 'Could not copy the invite link.');
        } catch {
            setStatus('Could not copy the invite link.');
        }
    };

    return (
        <View style={styles.recipientResults}>
            <Text style={styles.label} accessibilityRole="header">Invite with a link</Text>
            <Text style={styles.hint}>One person can use each link. Unused links expire after 7 days or when you revoke them.</Text>
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            {status ? <Text style={styles.hint} accessibilityLiveRegion="polite">{status}</Text> : null}
            {allowed ? (
                <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} disabled={busy} onPress={createLink}>
                    <Text style={styles.secondaryButtonText}>Create invite link</Text>
                </TouchableOpacity>
            ) : null}
            {link ? (
                <View style={styles.actions}>
                    <Text style={styles.hint}>Copy or share this link before you close.</Text>
                    <TouchableOpacity accessibilityRole="button" style={styles.dialogButton} onPress={copyLink}>
                        <Text style={styles.buttonText}>Copy invite link</Text>
                    </TouchableOpacity>
                    {Platform.OS !== 'web' ? (
                        <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton}
                            onPress={() => Share.share({ message: link.url }).catch(() => setStatus('Could not open sharing. Try copying the link.'))}>
                            <Text style={styles.secondaryButtonText}>Send invite link</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            ) : null}
            {invites.map(invite => (
                <View style={styles.recipientRow} key={invite.id}>
                    <View style={styles.memberIdentity}>
                        <Text style={styles.label}>{link?.id === invite.id ? 'New invite' : 'Unused invite'}</Text>
                        <Text style={styles.hint}>Expires {new Date(invite.expiresAt).toLocaleString()}</Text>
                    </View>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Revoke invite link"
                        style={styles.memberRemove} onPress={() => revokeLink(invite.id)} disabled={busy}>
                        <Text style={styles.dialogDangerText}>Revoke</Text>
                    </TouchableOpacity>
                </View>
            ))}
        </View>
    );
}
