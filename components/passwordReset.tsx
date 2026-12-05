import { useEffect, useRef, useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { createTemporaryAuthClient } from '@/services/supabaseClient';
import { verifyNewPassword } from '@/services/verifyPassword';
import { useListModalStyles, useLoginStyles } from '@/styles';

export type PasswordSaveResult = 'verified' | 'unverified';

type PasswordResetProps = {
    initialEmail: string;
    account?: { id: string; email: string };
    backToLogin: (email: string, result?: PasswordSaveResult) => void;
};

export default function PasswordReset({ initialEmail, account, backToLogin }: PasswordResetProps) {
    const styles = useLoginStyles();
    const modalStyles = useListModalStyles();
    const [recovery] = useState(createTemporaryAuthClient);
    const verifiedId = useRef<string | undefined>(undefined);
    const [result, setResult] = useState<PasswordSaveResult>();
    const [step, setStep] = useState<'email' | 'code' | 'password' | 'done'>('email');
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
            const { error } = await recovery.auth.resetPasswordForEmail(address);
            const rateLimited = error?.status === 429 || error?.code === 'over_email_send_rate_limit';
            if (error && !rateLimited) throw error;
            setEmail(address);
            setCode('');
            setResent(step === 'code' || rateLimited);
            setStep('code');
            if (rateLimited) setError('You can use your latest code, or wait a minute before requesting another.');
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
            if (error || !data.session || !data.user) {
                setError('Could not verify that code. Check your latest email or request a new code.');
                return;
            }
            if (account && data.user.id !== account.id) {
                void recovery.auth.signOut({ scope: 'local' }).catch(() => {});
                setError('That code is not for the account you are signed into.');
                return;
            }
            verifiedId.current = data.user.id;
            setCode('');
            setStep('password');
        } catch {
            setError('Could not verify that code. Try again.');
        } finally {
            setBusy(false);
        }
    };

    const savePassword = async () => {
        if (!recovery || busy || !verifiedId.current) return;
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
            const userId = verifiedId.current;
            const { data, error } = await recovery.auth.updateUser({ password });
            if (error) throw error;
            const checker = createTemporaryAuthClient();
            const verified = Boolean(checker && data.user?.id === userId
                && await verifyNewPassword(checker.auth, email, password, userId));
            if (checker && data.user?.id !== userId) checker.auth.dispose();
            const outcome = verified ? 'verified' : 'unverified';
            setPassword('');
            setConfirmPassword('');
            void recovery.auth.signOut({ scope: 'local' }).catch(() => {});
            if (account) {
                setResult(outcome);
                setStep('done');
            } else {
                backToLogin(email, outcome);
            }
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not save your password. Try again.');
        } finally {
            setBusy(false);
        }
    };

    const close = () => {
        if (step === 'password') {
            // This client never persists its session or signs in the main app.
            void recovery?.auth.signOut({ scope: 'local' }).catch(() => {});
        }
        backToLogin(email);
    };

    return (
        <View style={account ? modalStyles.actions : styles.form}>
            {step === 'email' ? (
                <>
                    {account ? <Text style={styles.text}>We’ll send a code to your sign-in email: {email}</Text> : (
                        <View style={styles.field}>
                            <Text style={styles.text}>Email</Text>
                            <TextInput accessibilityLabel="Email" style={styles.input} value={email} onChangeText={setEmail}
                                keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} editable={!busy} />
                        </View>
                    )}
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
                    {!account ? <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} disabled={busy}
                        onPress={() => { setCode(''); setError(''); setStep('email'); }}>
                        <Text style={styles.secondaryButtonText}>Use a different email</Text>
                    </TouchableOpacity> : null}
                </>
            ) : step === 'password' ? (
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
            ) : <Text accessibilityLiveRegion="polite" style={styles.text}>{result === 'verified'
                ? 'Password saved and verified. You can sign in with your email and password or keep using Google.'
                : 'Password saved, but we couldn’t verify email sign-in. Try it in a private window before signing out of Google.'}</Text>}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => close()} disabled={busy}>
                <Text style={styles.secondaryButtonText}>{account ? step === 'done' ? 'Done' : 'Cancel' : 'Back to log in'}</Text>
            </TouchableOpacity>
        </View>
    );
}
