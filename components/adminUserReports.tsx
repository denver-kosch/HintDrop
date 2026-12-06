import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import apiCall from '@/services/apiCall';
import { useAdminStyles } from '@/styles';

type Report = { id: number; username: string; reported_id: number; reason: string; details: string | null; source_list_id: number | null };
const reasons: Record<string, string> = { spam: 'Spam or scam', harassment: 'Harassment', other: 'Something else' };

export default function AdminUserReports() {
    const styles = useAdminStyles();
    const [reports, setReports] = useState<Report[]>([]);
    const [before, setBefore] = useState<number>();
    const [next, setNext] = useState<number | null>(null);
    const [reload, setReload] = useState(0);
    const [busy, setBusy] = useState<number>();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        apiCall<{ reports: Report[]; next: number | null }>('admin/api/user-reports', {
            body: { before }, signal: controller.signal,
        }).then(result => {
            if (controller.signal.aborted) return;
            setReports(result.reports);
            setNext(result.next);
        }).catch(() => {
            if (!controller.signal.aborted) setError("Couldn't load user reports.");
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [before, reload]);

    const review = async (id: number) => {
        if (busy) return;
        setBusy(id);
        setError('');
        try {
            await apiCall(`admin/api/user-reports/${id}`, { method: 'PATCH', body: { decision: 'reviewed' } });
            setReload(value => value + 1);
        } catch {
            setError("Couldn't close that report.");
        } finally {
            setBusy(undefined);
        }
    };

    return (
        <View style={styles.reviewGift}>
            <View style={styles.headerRow}>
                <Text accessibilityRole="header" style={styles.title}>Pending user reports</Text>
                <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => { setBefore(undefined); setReload(value => value + 1); }}>
                    <Text style={styles.buttonText}>Refresh</Text>
                </TouchableOpacity>
            </View>
            <Text style={styles.muted}>These reports came from list requests. Use Accounts to take action on a user.</Text>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {loading ? <ActivityIndicator accessibilityLabel="Loading user reports" /> : reports.length ? reports.map(report => (
                <View key={report.id} style={styles.row}>
                    <View style={styles.rowCopy}>
                        <Text style={styles.strong}>@{report.username} · {reasons[report.reason]}</Text>
                        <Text style={styles.muted}>Account #{report.reported_id}{report.source_list_id ? ` · List #${report.source_list_id}` : ''}</Text>
                        {report.details ? <Text style={styles.muted}>{report.details}</Text> : null}
                    </View>
                    <TouchableOpacity accessibilityRole="button" disabled={Boolean(busy)} style={styles.button} onPress={() => review(report.id)}>
                        <Text style={styles.buttonText}>{busy === report.id ? 'Saving…' : 'Mark reviewed'}</Text>
                    </TouchableOpacity>
                </View>
            )) : !error ? <Text style={styles.muted}>No pending user reports.</Text> : null}
            {!loading && next ? <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setBefore(next)}>
                <Text style={styles.buttonText}>More reports</Text>
            </TouchableOpacity> : null}
        </View>
    );
}
