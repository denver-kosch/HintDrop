import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Share, Switch, Text, TouchableOpacity, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import apiCall from '@/services/apiCall';
import { formatWishlistExport, isAdultExport } from '@/services/wishlistExport';
import { useListModalStyles } from '@/styles';
import type { Gift, List } from '@/types';

type Snapshot = { list: List; gifts: Gift[] };

export default function ExportWishlist({ listId, onBack }: { listId: number; onBack: () => void }) {
    const styles = useListModalStyles();
    const [snapshot, setSnapshot] = useState<Snapshot>();
    const [loadError, setLoadError] = useState('');
    const [retry, setRetry] = useState(0);
    const [includeNotes, setIncludeNotes] = useState(false);
    const [adultsOnly, setAdultsOnly] = useState(false);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const sharing = useRef(false);

    useEffect(() => {
        const controller = new AbortController();
        setSnapshot(undefined);
        setAdultsOnly(false);
        setLoadError('');
        apiCall<Snapshot>(`lists/${listId}`, { signal: controller.signal }).then(data => {
            if (controller.signal.aborted) return;
            if (data.list?.role !== 'owner' || data.list.id !== listId || data.list.is_closed) {
                setLoadError('Only the owner of an open list can export it.');
                return;
            }
            setSnapshot(data);
        }).catch(() => {
            if (!controller.signal.aborted) setLoadError('Could not load this wishlist for export.');
        });
        return () => controller.abort();
    }, [listId, retry]);

    const adult = snapshot ? isAdultExport(snapshot.list) : false;
    const message = snapshot && (!adult || adultsOnly) ? formatWishlistExport(snapshot.list, snapshot.gifts, includeNotes) : '';
    const webShare = Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.share === 'function';
    const canSend = Platform.OS !== 'web' || webShare;

    const exportText = async (action: 'copy' | 'send') => {
        if (!message || sharing.current) return;
        sharing.current = true;
        setBusy(true);
        setNotice('');
        setError('');
        try {
            if (action === 'copy') {
                const copied = await Clipboard.setStringAsync(message);
                if (!copied) throw new Error('Clipboard unavailable');
                setNotice('Wishlist copied.');
            } else if (webShare) {
                await navigator.share({ title: 'Kindwink wishlist', text: message });
            } else {
                await Share.share({ message }, { subject: 'Kindwink wishlist' });
            }
        } catch (err) {
            if (!(err instanceof Error && err.name === 'AbortError')) {
                setError(action === 'copy' ? 'Could not copy automatically. Select the preview text to copy it.'
                    : 'Could not open sharing. You can copy the text instead.');
            }
        } finally {
            sharing.current = false;
            setBusy(false);
        }
    };

    return (
        <>
            <Text style={styles.hint}>Send a text copy that works without Kindwink. It won't update when you edit the list, and you can't revoke a copy someone has received.</Text>
            {loadError ? (
                <View style={styles.actions}>
                    <Text accessibilityRole="alert" style={styles.errorText}>{loadError}</Text>
                    <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => setRetry(value => value + 1)}>
                        <Text style={styles.secondaryButtonText}>Try again</Text>
                    </TouchableOpacity>
                </View>
            ) : !snapshot ? <ActivityIndicator accessibilityLabel="Loading wishlist export" /> : (
                <>
                    {adult ? (
                        <View style={styles.dialogPrivacy}>
                            <View style={styles.dialogField}>
                                <Text style={styles.label}>18+ wishlist</Text>
                                <Text style={styles.hint}>A text copy has no age check. Only send it to adults.</Text>
                            </View>
                        </View>
                    ) : null}
                    {adult ? (
                        <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked: adultsOnly }}
                            disabled={busy} style={adultsOnly ? styles.secondaryButton : styles.dialogButton}
                            onPress={() => { setAdultsOnly(value => !value); setNotice(''); setError(''); }}>
                            <Text style={adultsOnly ? styles.secondaryButtonText : styles.buttonText}>
                                {adultsOnly ? 'Confirmed adults only' : "I'll only send this to adults"}
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                    {message ? (
                        <>
                            <View style={styles.dialogPrivacy}>
                                <View style={styles.privacyText}>
                                    <Text style={styles.label}>Include notes</Text>
                                    <Text style={styles.hint}>Adds the list and gift descriptions to the copy.</Text>
                                </View>
                                <Switch accessibilityLabel="Include notes" disabled={busy} value={includeNotes}
                                    onValueChange={value => { setIncludeNotes(value); setNotice(''); setError(''); }}
                                    trackColor={{ false: styles.switchTrack.backgroundColor, true: styles.switchTrack.color }} />
                            </View>
                            <View style={styles.actions}>
                                {canSend ? <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.dialogButton}
                                    onPress={() => exportText('send')}><Text style={styles.buttonText}>Share text</Text></TouchableOpacity> : null}
                                <TouchableOpacity accessibilityRole="button" disabled={busy}
                                    style={canSend ? styles.secondaryButton : styles.dialogButton} onPress={() => exportText('copy')}>
                                    <Text style={canSend ? styles.secondaryButtonText : styles.buttonText}>Copy text</Text>
                                </TouchableOpacity>
                            </View>
                            {notice ? <Text accessibilityLiveRegion="polite" style={styles.hint}>{notice}</Text> : null}
                            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
                            <View style={styles.recipientInfo}>
                                <Text accessibilityRole="header" style={styles.label}>Text preview</Text>
                                <Text selectable style={styles.hint}>{message}</Text>
                            </View>
                        </>
                    ) : null}
                </>
            )}
            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} disabled={busy} onPress={onBack}>
                <Text style={styles.secondaryButtonText}>Back to sharing</Text>
            </TouchableOpacity>
        </>
    );
}
