import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import apiCall from '@/services/apiCall';
import { listReportReasons, type ListReportReason } from '@/services/listReportReasons';
import { useAdminStyles } from '@/styles';

type Strike = {
    id: number;
    username: string;
    list_id: number;
    reason: ListReportReason;
    outcome: 'close_list' | 'confirm_violation';
    created_at: string;
    voided_at: string | null;
    active: number;
    recent: number;
};

export default function AdminStrikes({ superadmin }: { superadmin: boolean }) {
    const styles = useAdminStyles();
    const [query, setQuery] = useState('');
    const [username, setUsername] = useState('');
    const [history, setHistory] = useState<Strike[]>([]);
    const [cursors, setCursors] = useState<number[]>([]);
    const [next, setNext] = useState<number | null>(null);
    const [reload, setReload] = useState(0);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const before = cursors.at(-1);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        apiCall<{ strikes: Strike[]; next: number | null }>('admin/api/strikes', {
            body: { username, before }, signal: controller.signal,
        }).then(result => {
            if (!controller.signal.aborted) {
                setHistory(result.strikes);
                setNext(result.next);
            }
        }).catch(err => {
            if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Couldn't load the strike history.");
        }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [username, before, reload]);

    const search = () => {
        setUsername(query.trim());
        setCursors([]);
        setReload(value => value + 1);
    };

    const voidStrike = async (strike: Strike) => {
        if (busy || !window.confirm(`Void this strike for @${strike.username}? It won't count, but will stay in the history.`)) return;
        setBusy(true);
        setError('');
        try {
            await apiCall(`admin/api/strikes/${strike.id}`, { method: 'PATCH', body: { decision: 'void' } });
            setReload(value => value + 1);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't void the strike.");
        } finally {
            setBusy(false);
        }
    };

    return (
        <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.title}>Strike history</Text>
            <Text style={styles.muted}>Confirmed list violations only. Pending or dismissed reports don't count, and strikes don't automatically suspend anyone.</Text>
            <Text style={styles.muted}>Reopening a list doesn't remove a strike. A superadmin can void it if the original decision was wrong.</Text>
            <View style={styles.controls}>
                <TextInput style={[styles.input, styles.searchInput]} value={query} onChangeText={setQuery} onSubmitEditing={search}
                    accessibilityLabel="Filter strikes by exact username" placeholder="Exact username" maxLength={33}
                    autoCapitalize="none" autoCorrect={false} />
                <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={search}>
                    <Text style={styles.buttonText}>Search</Text>
                </TouchableOpacity>
            </View>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {loading ? <ActivityIndicator accessibilityLabel="Loading strike history" /> : history.length ? history.map(strike => (
                <View key={strike.id} style={styles.row}>
                    <View style={styles.rowCopy}>
                        <Text style={styles.strong}>@{strike.username}</Text>
                        <Text style={styles.muted}>{strike.active} active · {strike.recent} in the last 90 days</Text>
                        <Text style={styles.muted}>
                            {listReportReasons[strike.reason]} · List #{strike.list_id} · {new Date(strike.created_at).toLocaleDateString()}
                        </Text>
                        <Text style={styles.badge}>{strike.voided_at ? 'Voided' : strike.outcome === 'close_list' ? 'List closed' : 'Violation confirmed'}</Text>
                    </View>
                    {superadmin && !strike.voided_at ? (
                        <TouchableOpacity accessibilityRole="button" style={styles.button} disabled={busy} onPress={() => voidStrike(strike)}>
                            <Text style={styles.buttonText}>Void strike</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
            )) : !error ? <Text style={styles.muted}>No matching strikes.</Text> : null}
            {!loading && (before || next) ? (
                <View style={styles.controls}>
                    {before ? <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setCursors(items => items.slice(0, -1))}>
                        <Text style={styles.buttonText}>Previous</Text>
                    </TouchableOpacity> : null}
                    {next ? <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setCursors(items => [...items, next])}>
                        <Text style={styles.buttonText}>More strikes</Text>
                    </TouchableOpacity> : null}
                </View>
            ) : null}
        </View>
    );
}
