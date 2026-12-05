import { useEffect, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { prepareAuthPkce } from '@/services/authPkce';
import { createPasswordRecoveryClient } from '@/services/supabaseClient';
import { useLoginStyles } from '@/styles';

type PasswordResetProps = {
    initialEmail: string;
    backToLogin: (email: string, reset?: boolean) => void;
};

export default function PasswordReset({ initialEmail, backToLogin }: PasswordResetProps) {
    const styles = useLoginStyles();
    const [recovery] = useState(createPasswordRecoveryClient);
    const [step, setStep] = useState<'email' | 'code' | 'password'>('email');
    const [email, setEmail] = useState(initialEmail);
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [resent, setResent] = useState(false);

    useEffect(() => () => { void recovery?.auth.dispose(); }, [recovery]);

    const sendCode = async () => {
        if (!recovery || busy) return;
        setError('');
        const address = email.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
            setError('Enter a valid email address.');
            return;
        }

        setBusy(true);
        try {
            await prepareAuthPkce();
            const { error } = await recovery.auth.resetPasswordForEmail(address);
            if (error && error.code !== 'over_email_send_rate_limit') throw error;
            setEmail(address);
            setCode('');
            setResent(step === 'code');
            setStep('code');
        } catch {
            setError('Could not request a reset code. Try again shortly.');
        } finally {
            setBusy(false);
        }
    };

    const verifyCode = async () => {
        if (!recovery || busy) return;
        setError('');
        if (!/^\d{6,10}$/.test(code)) {
            setError('Enter the full code from your email.');
            return;
        }

        setBusy(true);
        try {
            const { data, error } = await recovery.auth.verifyOtp({ email, token: code, type: 'recovery' });
            if (error || !data.session) {
                setError('Could not verify that code. Check your latest email or request a new code.');
                return;
            }
            setCode('');
            setStep('password');
        } catch {
            setError('Could not verify that code. Try again.');
        } finally {
            setBusy(false);
        }
    };

    const savePassword = async () => {
        if (!recovery || busy) return;
        setError('');
        if (password.length < 8) {
            setError('Use at least 8 characters for your password.');
            return;
        }
        if (password !== confirmPassword) {
            setError('The passwords do not match.');
            return;
        }

        setBusy(true);
        try {
            const { error } = await recovery.auth.updateUser({ password });
            if (error) throw error;
            setPassword('');
            setConfirmPassword('');
            close(true);
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not save your password. Try again.');
        } finally {
            setBusy(false);
        }
    };

    const close = (reset = false) => {
        if (step === 'password') {
            // This client never persists its session or signs in the main app.
            void recovery?.auth.signOut({ scope: 'local' }).catch(() => {});
        }
        backToLogin(email, reset);
    };

    return (
        <View style={styles.form}>
            {step === 'email' ? (
                <>
                    <View style={styles.field}>
                        <Text style={styles.text}>Email</Text>
                        <TextInput accessibilityLabel="Email" style={styles.input} value={email} onChangeText={setEmail}
                            keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} editable={!busy} />
                    </View>
                    <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={sendCode} disabled={busy}>
                        <Text style={styles.buttonText}>{busy ? 'Please wait…' : 'Send reset code'}</Text>
                    </TouchableOpacity>
                </>
            ) : step === 'code' ? (
                <>
                    <Text accessibilityLiveRegion="polite" style={styles.text}>{resent
                        ? 'If the address has an account, check your inbox for the latest code.'
                        : 'If there is an account for ' + email + ', a reset code will arrive by email.'}</Text>
                    <View style={styles.field}>
                        <Text style={styles.text}>Reset code</Text>
                        <TextInput accessibilityLabel="Reset code" style={styles.input} value={code}
                            onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 10))}
                            keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} />
                    </View>
                    <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={verifyCode} disabled={busy}>
                        <Text style={styles.buttonText}>{busy ? 'Please wait…' : 'Verify code'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={sendCode} disabled={busy}>
                        <Text style={styles.secondaryButtonText}>Resend code</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} disabled={busy}
                        onPress={() => { setCode(''); setError(''); setStep('email'); }}>
                        <Text style={styles.secondaryButtonText}>Use a different email</Text>
                    </TouchableOpacity>
                </>
            ) : (
                <>
                    <View style={styles.field}>
                        <Text style={styles.text}>New password (at least 8 characters)</Text>
                        <TextInput accessibilityLabel="New password" style={styles.input} value={password} onChangeText={setPassword}
                            secureTextEntry autoComplete="new-password" editable={!busy} />
                    </View>
                    <View style={styles.field}>
                        <Text style={styles.text}>Confirm new password</Text>
                        <TextInput accessibilityLabel="Confirm new password" style={styles.input} value={confirmPassword} onChangeText={setConfirmPassword}
                            secureTextEntry autoComplete="new-password" editable={!busy} />
                    </View>
                    <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={savePassword} disabled={busy}>
                        <Text style={styles.buttonText}>{busy ? 'Please wait…' : 'Save new password'}</Text>
                    </TouchableOpacity>
                </>
            )}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => close()} disabled={busy}>
                <Text style={styles.secondaryButtonText}>Back to log in</Text>
            </TouchableOpacity>
        </View>
    );
}
