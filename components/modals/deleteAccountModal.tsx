import { useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import apiCall from '@/services/apiCall';
import { useListModalStyles } from '@/styles';

type DeleteAccountModalProps = {
    username: string;
    onClose: () => void;
    onDeleted: () => void;
};

const DeleteAccountModal = ({ username, onClose, onDeleted }: DeleteAccountModalProps) => {
    const styles = useListModalStyles();
    const [confirmedName, setConfirmedName] = useState('');
    const [code, setCode] = useState('');
    const [sent, setSent] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const running = useRef(false);
    const nameMatches = confirmedName === username;
    const canSubmit = nameMatches && /^\d{6,10}$/.test(code) && !busy;

    const run = async (action: () => Promise<void>) => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        setError('');
        try {
            await action();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        } finally {
            running.current = false;
            setBusy(false);
        }
    };

    const sendCode = () => run(async () => {
        await apiCall('users/me/deletion-code', { method: 'POST' });
        setCode('');
        setSent(true);
    });

    const deleteAccount = () => run(async () => {
        if (!canSubmit) return;
        await apiCall('users/me', { method: 'DELETE', body: { username: confirmedName, code } });
        onDeleted();
    });

    const close = () => { if (!running.current) onClose(); };

    return (
        <ListModalFrame title="Delete account" subtitle="This cannot be undone." glyph="lock" onClose={close}>
            <Text style={styles.hint}>
                Your profile, photos, lists and gifts will be deleted. Your reservations on other people's lists
                will be released. People with access to your lists will see a notice that the lists were removed.
            </Text>
            <View style={styles.dialogField}>
                <Text style={styles.label}>Type {username} to confirm</Text>
                <TextInput accessibilityLabel="Confirm username" value={confirmedName} onChangeText={setConfirmedName}
                    style={styles.input} editable={!busy} autoCapitalize="none" autoCorrect={false} maxLength={255} />
            </View>
            {sent ? (
                <View style={styles.dialogField}>
                    <Text style={styles.label}>Email verification code</Text>
                    <Text accessibilityLiveRegion="polite" style={styles.hint}>
                        We sent a code to your sign-in email. Enter it below to confirm deletion.
                    </Text>
                    <TextInput accessibilityLabel="Email verification code" value={code} onChangeText={setCode}
                        style={styles.input} editable={!busy} keyboardType="number-pad" autoComplete="one-time-code" maxLength={10} />
                </View>
            ) : null}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            <View style={styles.actions}>
                {sent ? (
                    <TouchableOpacity accessibilityRole="button" disabled={!canSubmit} onPress={deleteAccount}
                        style={[styles.dialogDangerButton, !canSubmit && styles.disabled]}>
                        <Text style={styles.dialogDangerText}>Permanently delete account</Text>
                    </TouchableOpacity>
                ) : null}
                <TouchableOpacity accessibilityRole="button" disabled={busy || !nameMatches} onPress={sendCode}
                    style={[sent ? styles.secondaryButton : styles.dialogButton, (busy || !nameMatches) && styles.disabled]}>
                    <Text style={sent ? styles.secondaryButtonText : styles.buttonText}>{sent ? 'Resend code' : 'Email me a code'}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={close}
                    style={[styles.secondaryButton, busy && styles.disabled]}>
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                </TouchableOpacity>
            </View>
        </ListModalFrame>
    );
};

export default DeleteAccountModal;
