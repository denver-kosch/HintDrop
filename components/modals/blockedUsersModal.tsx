import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import apiCall from '@/services/apiCall';
import { useListModalStyles } from '@/styles';

type BlockedUser = { id: number; username: string };

export default function BlockedUsersModal({ onClose }: { onClose: () => void }) {
    const styles = useListModalStyles();
    const [users, setUsers] = useState<BlockedUser[]>();
    const [input, setInput] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [reload, setReload] = useState(0);
    const submitting = useRef(false);
    const username = input.trim().replace(/^@/, '');
    const close = () => { if (!submitting.current) onClose(); };

    useEffect(() => {
        const controller = new AbortController();
        apiCall<{ users: BlockedUser[] }>('users/me/blocked', { signal: controller.signal })
            .then(data => { if (!controller.signal.aborted) setUsers(data.users); })
            .catch(err => { if (!controller.signal.aborted) setError(err.message); });
        return () => controller.abort();
    }, [reload]);

    const changeBlock = async (user?: BlockedUser) => {
        if (submitting.current || (!user && !confirm)) return;
        submitting.current = true;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            if (user) {
                await apiCall(`users/me/blocked/${user.id}`, { method: 'DELETE' });
                setUsers(current => current?.filter(item => item.id !== user.id));
                setNotice('User unblocked. Previous shares were not restored.');
            } else {
                await apiCall('users/me/blocked', { method: 'POST', body: { username: confirm } });
                setInput('');
                setConfirm('');
                setNotice('User blocked.');
            }
            setReload(value => value + 1);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not update blocked users.');
        } finally {
            submitting.current = false;
            setBusy(false);
        }
    };

    return (
        <ListModalFrame title="Blocked users" glyph="lock" onClose={close}>
            {confirm ? (
                <View style={styles.actions}>
                    <Text style={styles.label}>Block @{confirm}?</Text>
                    <Text style={styles.hint}>You won’t be able to share lists with each other. Existing access and those reservations will be removed.</Text>
                    <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.dialogDangerButton} onPress={() => changeBlock()}>
                        <Text style={styles.dialogDangerText}>{busy ? 'Blocking…' : 'Confirm block'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.secondaryButton} onPress={() => setConfirm('')}>
                        <Text style={styles.secondaryButtonText}>Cancel block</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <>
                    <View style={styles.dialogField}>
                        <Text style={styles.label}>Block by username</Text>
                        <TextInput accessibilityLabel="Username to block" value={input} onChangeText={setInput}
                            editable={!busy} style={styles.input} autoCapitalize="none" autoCorrect={false} maxLength={256} />
                        <TouchableOpacity accessibilityRole="button" disabled={!username || busy}
                            style={[styles.dialogButton, (!username || busy) && styles.disabled]}
                            onPress={() => { setError(''); setNotice(''); setConfirm(username); }}>
                            <Text style={styles.buttonText}>Block user</Text>
                        </TouchableOpacity>
                    </View>
                    {!users && !error ? <ActivityIndicator accessibilityLabel="Loading blocked users" /> : null}
                    {users?.length === 0 ? <Text style={styles.hint}>You haven’t blocked anyone.</Text> : null}
                    {users?.map(user => (
                        <View key={user.id} style={styles.recipientRow}>
                            <Text style={styles.recipientUsername}>@{user.username}</Text>
                            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Unblock @${user.username}`}
                                disabled={busy} style={styles.secondaryButton} onPress={() => changeBlock(user)}>
                                <Text style={styles.secondaryButtonText}>Unblock</Text>
                            </TouchableOpacity>
                        </View>
                    ))}
                    {!users && error ? <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton}
                        onPress={() => { setError(''); setReload(value => value + 1); }}>
                        <Text style={styles.secondaryButtonText}>Try again</Text>
                    </TouchableOpacity> : null}
                </>
            )}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            {notice ? <Text accessibilityLiveRegion="polite" style={styles.hint}>{notice}</Text> : null}
            <TouchableOpacity accessibilityRole="button" disabled={busy} style={styles.secondaryButton} onPress={close}>
                <Text style={styles.secondaryButtonText}>Done</Text>
            </TouchableOpacity>
        </ListModalFrame>
    );
}
