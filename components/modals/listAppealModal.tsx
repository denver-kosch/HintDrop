import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import apiCall from '@/services/apiCall';
import { useListModalStyles } from '@/styles';

type Appeal = { decision: 'reopen' | 'uphold' | null };

export default function ListAppealModal({ listId, onClose }: { listId: number; onClose: () => void }) {
    const styles = useListModalStyles();
    const [appeal, setAppeal] = useState<Appeal | null>();
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);
    const sending = useRef(false);
    const pending = appeal?.decision === null;
    const close = () => { if (!sending.current) onClose(); };

    useEffect(() => {
        const controller = new AbortController();
        apiCall<{ appeal: Appeal | null }>(`lists/${listId}/appeal`, { signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setAppeal(data.appeal); })
            .catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [listId, retry]);

    const submit = async () => {
        if (sending.current || pending || !note.trim()) return;
        sending.current = true;
        setBusy(true);
        setError('');
        try {
            await apiCall(`lists/${listId}/appeal`, { method: 'POST', body: { note: note.trim() } });
            setAppeal({ decision: null });
            setNote('');
        } catch (err) {
            if (err instanceof Error && 'code' in err && err.code === 'APPEAL_PENDING') setAppeal({ decision: null });
            else setError(err instanceof Error ? err.message : 'Could not send this appeal.');
        } finally {
            sending.current = false;
            setBusy(false);
        }
    };

    return (
        <ListModalFrame title="Appeal list closure" subtitle="Only HintDrop staff will see your appeal." onClose={close}>
            {pending ? <Text accessibilityLiveRegion="polite" style={styles.hint}>
                Your appeal is waiting for review. The list stays closed in the meantime. We’ll post the decision on Home.
            </Text> : appeal !== undefined ? (
                <View style={styles.dialogField}>
                    {appeal?.decision === 'uphold' ? <Text style={styles.hint}>Your last appeal was denied. You can make changes and appeal again.</Text> : null}
                    <Text style={styles.label}>Why should this list be reopened?</Text>
                    <Text style={styles.hint}>Tell us what you changed or why you think the list was closed by mistake.</Text>
                    <TextInput accessibilityLabel="Appeal explanation" value={note} onChangeText={setNote}
                        maxLength={500} multiline editable={!busy} style={[styles.input, styles.multiline]} />
                    <TouchableOpacity accessibilityRole="button" disabled={!note.trim() || busy}
                        style={[styles.dialogButton, (!note.trim() || busy) && styles.disabled]} onPress={submit}>
                        <Text style={styles.buttonText}>{busy ? 'Sending…' : 'Submit appeal'}</Text>
                    </TouchableOpacity>
                </View>
            ) : !error ? <ActivityIndicator accessibilityLabel="Loading appeal status" /> : null}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            {appeal === undefined && error ? <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton}
                onPress={() => { setError(''); setRetry(value => value + 1); }}>
                <Text style={styles.secondaryButtonText}>Try again</Text>
            </TouchableOpacity> : null}
            <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.secondaryButton} onPress={close}>
                <Text style={styles.secondaryButtonText}>Done</Text>
            </TouchableOpacity>
        </ListModalFrame>
    );
}
