import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import apiCall from '@/services/apiCall';
import { feedbackCategories, type FeedbackCategory } from '@/services/feedbackCategories';
import { useAdminStyles } from '@/styles';

type ReviewStatus = 'pending' | 'reviewed';
type Feedback = {
    id: number; username: string; category: FeedbackCategory; message: string;
    created_at: string; reviewed_at: string | null;
};

const dateLabel = (value: string) => new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' });

export default function AdminFeedback({ onAccessDenied }: { onAccessDenied: () => void }) {
    const styles = useAdminStyles();
    const [status, setStatus] = useState<ReviewStatus>('pending');
    const [cursors, setCursors] = useState<number[]>([]);
    const [feedback, setFeedback] = useState<Feedback[]>([]);
    const [next, setNext] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [reload, setReload] = useState(0);
    const [busy, setBusy] = useState<number>();
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const reviewing = useRef(false);
    const before = cursors.at(-1);

    useEffect(() => {
        const controller = new AbortController();
        const signal = controller.signal;
        setLoading(true);
        setError('');
        apiCall<{ feedback: Feedback[]; next: number | null }>('admin/api/feedback', { signal, body: { status, before } })
            .then(result => {
                if (signal.aborted) return;
                setFeedback(result.feedback);
                setNext(result.next);
            })
            .catch(err => {
                if (signal.aborted) return;
                if (err?.status === 401 || err?.status === 403) onAccessDenied();
                else {
                    setFeedback([]);
                    setNext(null);
                    setError("Couldn't load feedback. Try again.");
                }
            })
            .finally(() => { if (!signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [status, before, reload, onAccessDenied]);

    const review = async (id: number) => {
        if (reviewing.current) return;
        reviewing.current = true;
        setBusy(id);
        setError('');
        setNotice('');
        try {
            await apiCall(`admin/api/feedback/${id}`, { method: 'PATCH', body: { reviewed: true } });
            setNotice('Marked as reviewed.');
            setReload(value => value + 1);
        } catch (err) {
            const statusCode = err instanceof Error && 'status' in err ? err.status : undefined;
            if (statusCode === 401 || statusCode === 403) onAccessDenied();
            else if (statusCode === 404) {
                setNotice('That feedback is no longer pending.');
                setReload(value => value + 1);
            } else setError("Couldn't mark feedback as reviewed. Try again.");
        } finally {
            reviewing.current = false;
            setBusy(undefined);
        }
    };

    const chooseStatus = (value: ReviewStatus) => {
        if (value === status) return;
        setLoading(true);
        setStatus(value);
        setCursors([]);
        setNotice('');
    };

    return (
        <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.title}>Beta feedback</Text>
            <Text style={styles.muted}>Suggestions, bugs, and things testers found confusing.</Text>
            <View style={styles.controls}>
                {(['pending', 'reviewed'] as const).map(value => (
                    <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected: status === value }} disabled={busy != null}
                        style={[styles.button, status === value && styles.active]} onPress={() => chooseStatus(value)}>
                        <Text style={[styles.buttonText, status === value && styles.activeText]}>{value === 'pending' ? 'Pending' : 'Reviewed'}</Text>
                    </TouchableOpacity>
                ))}
                <TouchableOpacity accessibilityRole="button" disabled={busy != null} style={styles.button} onPress={() => setReload(value => value + 1)}>
                    <Text style={styles.buttonText}>Refresh</Text>
                </TouchableOpacity>
            </View>
            {notice ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{notice}</Text> : null}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {loading ? <ActivityIndicator accessibilityLabel="Loading feedback" /> : feedback.map(item => (
                <View key={item.id} style={styles.reviewGift}>
                    <Text style={styles.strong}>{feedbackCategories[item.category]}</Text>
                    <Text style={styles.muted}>@{item.username} · {dateLabel(item.created_at)}</Text>
                    <Text selectable style={styles.strong}>{item.message}</Text>
                    {item.reviewed_at ? <Text style={styles.muted}>Reviewed {dateLabel(item.reviewed_at)}</Text> : (
                        <TouchableOpacity accessibilityRole="button" disabled={busy != null} style={styles.button} onPress={() => review(item.id)}>
                            <Text style={styles.buttonText}>{busy === item.id ? 'Saving…' : 'Mark reviewed'}</Text>
                        </TouchableOpacity>
                    )}
                </View>
            ))}
            {!loading && !error && feedback.length === 0 ? <Text style={styles.muted}>No {status} feedback.</Text> : null}
            {!loading && (before != null || next != null) ? (
                <View style={styles.controls}>
                    {before != null ? <TouchableOpacity accessibilityRole="button" disabled={busy != null} style={styles.button}
                        onPress={() => { setLoading(true); setCursors(items => items.slice(0, -1)); }}>
                        <Text style={styles.buttonText}>Previous page</Text>
                    </TouchableOpacity> : null}
                    {next != null ? <TouchableOpacity accessibilityRole="button" disabled={busy != null} style={styles.button}
                        onPress={() => { setLoading(true); setCursors(items => [...items, next]); }}>
                        <Text style={styles.buttonText}>Next page</Text>
                    </TouchableOpacity> : null}
                </View>
            ) : null}
        </View>
    );
}
