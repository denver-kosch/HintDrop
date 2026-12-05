import { useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import apiCall from '@/services/apiCall';
import { listReportReasons, type ListReportReason } from '@/services/listReportReasons';
import { useListModalStyles } from '@/styles';

type ReportListModalProps = {
    listId: number;
    onClose: () => void;
    onReported: (alreadyReported: boolean) => void;
};

const reasons = Object.entries(listReportReasons) as [ListReportReason, string][];

export default function ReportListModal({ listId, onClose, onReported }: ReportListModalProps) {
    const styles = useListModalStyles();
    const [reason, setReason] = useState<ListReportReason>();
    const [details, setDetails] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submitting = useRef(false);
    const canSubmit = Boolean(reason && (reason !== 'other' || details.trim()) && !busy);

    const submit = async () => {
        if (!canSubmit || submitting.current) return;
        submitting.current = true;
        setBusy(true);
        setError('');
        try {
            const { alreadyReported } = await apiCall<{ alreadyReported: boolean }>(`lists/${listId}/report`, {
                method: 'POST', body: { reason, details: details.trim() },
            });
            onReported(alreadyReported);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not send this report.');
        } finally {
            setBusy(false);
            submitting.current = false;
        }
    };

    const close = () => { if (!submitting.current) onClose(); };

    return (
        <ListModalFrame title="Report list" subtitle="Only HintDrop staff can see your report." onClose={close}>
            <View style={styles.dialogField} accessibilityRole="radiogroup">
                <Text style={styles.label}>What are you reporting?</Text>
                {reasons.map(([key, label]) => (
                    <TouchableOpacity key={key} accessibilityRole="radio" accessibilityState={{ checked: reason === key, disabled: busy }}
                        style={[styles.recipientRow, reason === key && styles.reportSelection]}
                        disabled={busy} onPress={() => setReason(key)}>
                        <Text style={styles.recipientUsername}>{label}</Text>
                    </TouchableOpacity>
                ))}
            </View>
            <View style={styles.dialogField}>
                <Text style={styles.label}>{reason === 'other' ? 'Details (required)' : 'Details (optional)'}</Text>
                <Text style={styles.hint}>For example, tell us which gift to look at. Leave out personal information.</Text>
                <TextInput accessibilityLabel="Report details" value={details} onChangeText={setDetails}
                    multiline maxLength={500} editable={!busy} style={[styles.input, styles.multiline]} />
            </View>
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            <View style={styles.actions}>
                <TouchableOpacity accessibilityRole="button" disabled={!canSubmit}
                    style={[styles.dialogButton, !canSubmit && styles.disabled]} onPress={submit}>
                    <Text style={styles.buttonText}>{busy ? 'Sending…' : 'Send report'}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.secondaryButton} onPress={close}>
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>
            </View>
        </ListModalFrame>
    );
}
