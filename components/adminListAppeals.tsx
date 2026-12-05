import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import apiCall from '@/services/apiCall';
import { useAdminStyles } from '@/styles';

export type ListAppeal = {
    id: number;
    list_id: number;
    name: string;
    owner: string;
    adult_by_owner: boolean;
    adult_by_staff: boolean;
    closed: boolean;
    note: string;
    created_at: string;
};

export default function AdminListAppeals({ onOpen }: { onOpen: (appeal: ListAppeal) => void }) {
    const styles = useAdminStyles();
    const [appeals, setAppeals] = useState<ListAppeal[]>([]);
    const [cursors, setCursors] = useState<number[]>([]);
    const [next, setNext] = useState<number | null>(null);
    const [reload, setReload] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const before = cursors.at(-1);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        apiCall<{ appeals: ListAppeal[]; next: number | null }>('admin/api/list-appeals', {
            body: { before }, signal: controller.signal,
        }).then(result => {
            if (controller.signal.aborted) return;
            setAppeals(result.appeals);
            setNext(result.next);
        }).catch(err => {
            if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not load list appeals.');
        }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [before, reload]);

    return (
        <View style={styles.reviewGift}>
            <View style={styles.headerRow}>
                <Text accessibilityRole="header" style={styles.title}>Pending list appeals</Text>
                <TouchableOpacity accessibilityRole="button" style={styles.button}
                    onPress={() => { setCursors([]); setReload(value => value + 1); }}>
                    <Text style={styles.buttonText}>Refresh appeals</Text>
                </TouchableOpacity>
            </View>
            {loading ? <ActivityIndicator accessibilityLabel="Loading list appeals" /> : error
                ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                : appeals.length ? appeals.map(appeal => (
                    <View key={appeal.id} style={styles.row}>
                        <View style={styles.rowCopy}>
                            <Text style={styles.strong}>{appeal.name}</Text>
                            <Text style={styles.muted}>List #{appeal.list_id} · @{appeal.owner} · {new Date(appeal.created_at).toLocaleDateString()}</Text>
                        </View>
                        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => onOpen(appeal)}>
                            <Text style={styles.buttonText}>Review appeal</Text>
                        </TouchableOpacity>
                    </View>
                )) : <Text style={styles.muted}>No pending appeals on this page.</Text>}
            {!loading && !error && (before || next) ? (
                <View style={styles.controls}>
                    {before ? <TouchableOpacity accessibilityRole="button" style={styles.button}
                        onPress={() => setCursors(items => items.slice(0, -1))}><Text style={styles.buttonText}>Previous appeals</Text></TouchableOpacity> : null}
                    {next ? <TouchableOpacity accessibilityRole="button" style={styles.button}
                        onPress={() => setCursors(items => [...items, next])}><Text style={styles.buttonText}>More appeals</Text></TouchableOpacity> : null}
                </View>
            ) : null}
        </View>
    );
}
