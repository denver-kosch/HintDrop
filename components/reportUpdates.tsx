import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { CollectionButton } from '@/components/collectionControls';
import apiCall from '@/services/apiCall';
import { useToken } from '@/hooks/storeHooks';
import { useHomeStyles } from '@/styles';

const messages = {
    close_list: 'We reviewed your report and closed the list. Thanks for letting us know.',
    dismiss: 'We reviewed your report and did not close the list based on this report. Thanks for letting us know.',
    confirm_violation: 'We reviewed your report and confirmed a violation. The list remains open. Thanks for letting us know.',
    reopen: 'We approved your appeal and reopened your list.',
    uphold: 'We reviewed your appeal and your list will stay closed.',
};
const sources = ['report-updates', 'appeal-updates'] as const;
type Update = { id: number; decision: keyof typeof messages; reviewed_at: string };
type UpdateWithSource = Update & { source: typeof sources[number] };

export default function ReportUpdates() {
    const token = useToken();
    const styles = useHomeStyles();
    const [inbox, setInbox] = useState<{ token: string; updates: UpdateWithSource[] }>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [reload, setReload] = useState(0);
    const updates = inbox?.token === token ? inbox?.updates : undefined;

    useFocusEffect(useCallback(() => {
        if (!token) return;
        const controller = new AbortController();
        Promise.all(sources.map(async source => {
            try {
                const { updates } = await apiCall<{ updates: Update[] }>('users/me/' + source, { signal: controller.signal });
                return updates.map(update => ({ ...update, source }));
            } catch { return []; }
        })).then(results => {
            if (!controller.signal.aborted) {
                setInbox({ token, updates: results.flat().sort((a, b) => Date.parse(b.reviewed_at) - Date.parse(a.reviewed_at)) });
            }
        });
        return () => controller.abort();
    }, [token, reload]));

    const dismiss = async (update: UpdateWithSource) => {
        if (!token || busy) return;
        setError('');
        setBusy(true);
        try {
            await apiCall(`users/me/${update.source}/${update.id}`, { method: 'DELETE' });
            setInbox(current => {
                if (current?.token !== token) return current;
                return { token, updates: current.updates.filter(item => item.source !== update.source || item.id !== update.id) };
            });
            setReload(value => value + 1);
        } catch {
            setError('Could not dismiss the update. Try again.');
        } finally {
            setBusy(false);
        }
    };

    if (!updates?.length) return null;
    return (
        <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.cardTitle}>Reports and appeals</Text>
            {updates.map(update => (
                <View key={update.source + update.id} style={styles.homeSection}>
                    <Text style={styles.muted}>{new Date(update.reviewed_at).toLocaleDateString()}</Text>
                    <Text style={styles.muted}>{messages[update.decision]}</Text>
                    <CollectionButton label="Dismiss update" disabled={busy}
                        styles={styles} onPress={() => dismiss(update)} />
                </View>
            ))}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
        </View>
    );
}
