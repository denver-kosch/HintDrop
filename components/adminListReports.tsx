import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import apiCall from '@/services/apiCall';
import { listReportReasons, type ListReportReason } from '@/services/listReportReasons';
import { useAdminStyles } from '@/styles';

export type ListReport = {
    id: number;
    list_id: number;
    name: string;
    owner: string;
    adult_by_owner: boolean;
    adult_by_staff: boolean;
    closed: boolean;
    reason: ListReportReason;
    details: string | null;
    created_at: string;
};

export default function AdminListReports({ onOpen }: { onOpen: (report: ListReport) => void }) {
    const styles = useAdminStyles();
    const [reports, setReports] = useState<ListReport[]>([]);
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
        apiCall<{ reports: ListReport[]; next: number | null }>('admin/api/list-reports', {
            body: { before }, signal: controller.signal,
        }).then(result => {
            if (controller.signal.aborted) return;
            setReports(result.reports);
            setNext(result.next);
        }).catch(err => {
            if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not load list reports.');
        }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
        return () => controller.abort();
    }, [before, reload]);

    const refresh = () => { setCursors([]); setReload(current => current + 1); };

    return (
        <View style={styles.reviewGift}>
            <View style={styles.headerRow}>
                <Text accessibilityRole="header" style={styles.title}>Pending list reports</Text>
                <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={refresh}>
                    <Text style={styles.buttonText}>Refresh reports</Text>
                </TouchableOpacity>
            </View>
            {loading ? <ActivityIndicator accessibilityLabel="Loading list reports" /> : error
                ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                : reports.length ? reports.map(report => (
                    <View key={report.id} style={styles.row}>
                        <View style={styles.rowCopy}>
                            <Text style={styles.strong}>{listReportReasons[report.reason]}</Text>
                            <Text style={styles.muted}>{report.name} · List #{report.list_id}</Text>
                            <Text style={styles.muted}>{new Date(report.created_at).toLocaleDateString()}</Text>
                        </View>
                        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => onOpen(report)}>
                            <Text style={styles.buttonText}>Review report</Text>
                        </TouchableOpacity>
                    </View>
                )) : <Text style={styles.muted}>No pending reports on this page.</Text>}
            {!loading && !error && (before || next) ? (
                <View style={styles.controls}>
                    {before ? <TouchableOpacity accessibilityRole="button" style={styles.button}
                        onPress={() => setCursors(items => items.slice(0, -1))}><Text style={styles.buttonText}>Previous reports</Text></TouchableOpacity> : null}
                    {next ? <TouchableOpacity accessibilityRole="button" style={styles.button}
                        onPress={() => setCursors(items => [...items, next])}><Text style={styles.buttonText}>More reports</Text></TouchableOpacity> : null}
                </View>
            ) : null}
        </View>
    );
}
