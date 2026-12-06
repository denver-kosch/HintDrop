import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { CollectionButton } from '@/components/collectionControls';
import ListModalFrame from '@/components/modals/listModalFrame';
import { useListStyles } from '@/styles';

type QuickActionProps = {
    title: string;
    onClose: () => void;
    quickAction?: { label: string; run: () => Promise<void> };
    action?: string;
    question?: string;
    detail?: string;
    onConfirm?: () => Promise<void>;
};

export default function QuickActionModal({ title, action, question, detail, onClose, onConfirm, quickAction }: QuickActionProps) {
    const styles = useListStyles();
    const [confirming, setConfirming] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [stale, setStale] = useState(false);
    const submitting = useRef(false);

    const close = () => { if (!submitting.current) onClose(); };
    const runAction = async (run: () => Promise<void>) => {
        if (submitting.current || stale) return;
        submitting.current = true;
        setBusy(true);
        setError('');
        try {
            await run();
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn't complete that action.");
            setStale(err instanceof Error && 'code' in err && err.code === 'LIST_GIFT_COUNT_CHANGED');
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    };

    return (
        <ListModalFrame title={confirming && question ? question : 'Quick actions'} subtitle={confirming ? undefined : title} onClose={close}>
            {confirming ? <Text style={styles.muted}>{detail}</Text> : null}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            <View style={styles.actions}>
                {confirming && action && onConfirm ? (
                    <>
                        <CollectionButton key="keep" label="Cancel" tone="primary" styles={styles} disabled={busy} onPress={close} />
                        <CollectionButton key="confirm" label={busy ? 'Working…' : action} tone="danger" styles={styles}
                            disabled={busy || stale} onPress={() => void runAction(onConfirm)} />
                    </>
                ) : (
                    <>
                        {quickAction ? (
                            <CollectionButton label={busy ? 'Working…' : quickAction.label} styles={styles}
                                disabled={busy} onPress={() => void runAction(quickAction.run)} />
                        ) : null}
                        {action && onConfirm ? <CollectionButton key="choose" label={action} tone="danger" styles={styles} disabled={busy}
                            onPress={() => { setError(''); setConfirming(true); }} /> : null}
                        <CollectionButton key="close" label="Cancel" styles={styles} disabled={busy} onPress={close} />
                    </>
                )}
            </View>
        </ListModalFrame>
    );
}
