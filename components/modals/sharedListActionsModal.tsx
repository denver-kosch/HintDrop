import { useRef, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import apiCall from '@/services/apiCall';
import { useListModalStyles } from '@/styles';

type Action = 'leave' | 'block';

export default function SharedListActionsModal({ listId, canBlock, onClose, onDone }: {
    listId: number;
    canBlock: boolean;
    onClose: () => void;
    onDone: () => void;
}) {
    const styles = useListModalStyles();
    const [action, setAction] = useState<Action>();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submitting = useRef(false);
    const close = () => { if (!submitting.current) onClose(); };

    const confirm = async () => {
        if (!action || submitting.current) return;
        submitting.current = true;
        setBusy(true);
        setError('');
        try {
            if (action === 'leave') await apiCall(`lists/${listId}/membership`, { method: 'DELETE' });
            else await apiCall('users/me/blocked', { method: 'POST', body: { listId } });
            onDone();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not update sharing. Try again.');
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    };

    return (
        <ListModalFrame title={action === 'leave' ? 'Leave list?' : action === 'block' ? 'Block list owner?' : 'Sharing options'} onClose={close}>
            {action ? (
                <>
                    <Text style={styles.hint}>{action === 'leave'
                        ? 'This list will be removed from your account. Your reservations on it will be released.'
                        : 'You won’t be able to share lists with each other. Existing access between you will be removed and those reservations will be released.'}</Text>
                    {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
                </>
            ) : null}
            <View style={styles.actions}>
                {!action || action === 'leave' ? (
                    <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.dialogDangerButton}
                        onPress={() => action ? void confirm() : setAction('leave')}>
                        <Text style={styles.dialogDangerText}>{busy ? 'Leaving…' : 'Leave list'}</Text>
                    </TouchableOpacity>
                ) : null}
                {canBlock && (!action || action === 'block') ? (
                    <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.dialogDangerButton}
                        onPress={() => action ? void confirm() : setAction('block')}>
                        <Text style={styles.dialogDangerText}>{busy ? 'Blocking…' : 'Block list owner'}</Text>
                    </TouchableOpacity>
                ) : null}
                <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.secondaryButton}
                    onPress={() => action ? setAction(undefined) : close()}>
                    <Text style={styles.secondaryButtonText}>{action ? 'Back' : 'Cancel'}</Text>
                </TouchableOpacity>
            </View>
        </ListModalFrame>
    );
}
