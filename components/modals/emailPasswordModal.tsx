import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity } from 'react-native';
import ListModalFrame from '@/components/modals/listModalFrame';
import PasswordReset from '@/components/passwordReset';
import { supabase } from '@/services/supabaseClient';
import { useListModalStyles } from '@/styles';

export default function EmailPasswordModal({ onClose }: { onClose: () => void }) {
    const styles = useListModalStyles();
    const [account, setAccount] = useState<{ id: string; email: string }>();
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        supabase?.auth.getUser().then(({ data, error }) => {
            if (!active) return;
            if (error || !data.user?.email || !data.user.email_confirmed_at) {
                setError('Could not verify your sign-in email. Sign in again and retry.');
            } else {
                setAccount({ id: data.user.id, email: data.user.email });
            }
        }).catch(() => {
            if (active) setError('Could not check your sign-in email. Try again later.');
        });
        return () => { active = false; };
    }, []);

    return (
        <ListModalFrame title="Email password" glyph="lock" subtitle="Add or change a password without removing Google sign-in." onClose={onClose}>
            {account ? <PasswordReset initialEmail={account.email} account={account} backToLogin={onClose} />
                : error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
                    : <ActivityIndicator accessibilityLabel="Checking your email" />}
            {!account ? (
                <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={onClose}>
                    <Text style={styles.secondaryButtonText}>Done</Text>
                </TouchableOpacity>
            ) : null}
        </ListModalFrame>
    );
}
