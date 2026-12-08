import { useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import apiCall from '@/services/apiCall';
import { feedbackCategories, type FeedbackCategory } from '@/services/feedbackCategories';
import { useListModalStyles } from '@/styles';

const categories = Object.entries(feedbackCategories) as [FeedbackCategory, string][];
const messageLimit = 1500;

export default function FeedbackModal({ onClose }: { onClose: () => void }) {
    const styles = useListModalStyles();
    const [category, setCategory] = useState<FeedbackCategory>();
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');
    const submitting = useRef(false);
    const canSubmit = Boolean(category && message.trim() && !busy);

    const submit = async () => {
        if (!canSubmit || submitting.current) return;
        submitting.current = true;
        setBusy(true);
        setError('');
        try {
            await apiCall('feedback', { method: 'POST', body: { category, message: message.trim() } });
            setSent(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't send feedback. Try again.");
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    };

    const close = () => { if (!submitting.current) onClose(); };

    return (
        <ListModalFrame title={sent ? 'Feedback sent' : 'Send feedback'} glyph={sent ? 'check' : 'pencil'}
            subtitle={sent ? 'Thanks for helping improve Kindwink.' : 'Only Kindwink staff can see your feedback.'} onClose={close}>
            {sent ? (
                <TouchableOpacity accessibilityRole="button" style={styles.dialogButton} onPress={close}>
                    <Text style={styles.buttonText}>Done</Text>
                </TouchableOpacity>
            ) : <>
                <View style={styles.dialogField} accessibilityRole="radiogroup">
                    <Text style={styles.label}>What would you like to tell us about?</Text>
                    {categories.map(([key, label]) => (
                        <TouchableOpacity key={key} accessibilityRole="radio" accessibilityState={{ checked: category === key, disabled: busy }}
                            style={[styles.recipientRow, category === key && styles.reportSelection]}
                            disabled={busy} onPress={() => setCategory(key)}>
                            <Text style={styles.recipientUsername}>{label}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
                <View style={styles.dialogField}>
                    <Text style={styles.label}>Your feedback</Text>
                    <Text style={styles.hint}>Tell us what happened or what you expected. Don't include passwords or other private information.</Text>
                    <TextInput accessibilityLabel="Your feedback" value={message} onChangeText={setMessage} multiline
                        maxLength={messageLimit} editable={!busy} style={[styles.input, styles.multiline]} />
                    <Text style={styles.hint}>{message.length} / {messageLimit}</Text>
                </View>
                {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
                <View style={styles.actions}>
                    <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !canSubmit, busy }} disabled={!canSubmit}
                        style={[styles.dialogButton, !canSubmit && styles.disabled]} onPress={submit}>
                        <Text style={styles.buttonText}>{busy ? 'Sending…' : 'Send feedback'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.secondaryButton} onPress={close}>
                        <Text style={styles.secondaryButtonText}>Cancel</Text>
                    </TouchableOpacity>
                </View>
            </>}
        </ListModalFrame>
    );
}
