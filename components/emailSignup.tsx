import { SignupGuidelines } from '@/components/communityGuidelines';
import SignupNameFields from '@/components/signupNameFields';
import { rememberSignupGuidelines } from '@/services/signupGuidelines';
import { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { prepareAuthPkce } from '@/services/authPkce';
import { supabase } from '@/services/supabaseClient';
import { useLoginStyles } from '@/styles';

type EmailSignupProps = { backToLogin: () => void };

export default function EmailSignup({ backToLogin }: EmailSignupProps) {
    const styles = useLoginStyles();
    const [email, setEmail] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [confirmedAddress, setConfirmedAddress] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [guidelinesVisible, setGuidelinesVisible] = useState(false);
    const [guidelinesUnderstood, setGuidelinesUnderstood] = useState(false);

    const sendCode = async () => {
        if (!supabase || busy) return;
        const address = email.trim().toLowerCase();
        setError('');
        if (!firstName.trim()) {
            setError('Enter your first name.');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
            setError('Enter a valid email address.');
            return;
        }
        if (password.length < 8) {
            setError('Use at least 8 characters for your password.');
            return;
        }

        if (!guidelinesUnderstood) {
            setGuidelinesVisible(true);
            return;
        }
        rememberSignupGuidelines(address);

        setBusy(true);
        try {
            await prepareAuthPkce();
            const { error } = await supabase.auth.signUp({
                email: address, password,
                options: { data: { hintdrop_signup: { first_name: firstName.trim(), last_name: lastName.trim() } } },
            });
            if (error && error.code !== 'user_already_exists' && error.code !== 'email_exists') throw error;
            setConfirmedAddress(address);
            setPassword('');
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not create your account. Try again.');
        } finally {
            setBusy(false);
        }
    };

    const verifyCode = async () => {
        if (!supabase || busy) return;
        setError('');
        setNotice('');
        if (!/^\d{6,10}$/.test(code)) {
            setError('Enter the full code from your email.');
            return;
        }

        setBusy(true);
        try {
            const { data, error } = await supabase.auth.verifyOtp({
                email: confirmedAddress, token: code, type: 'email',
            });
            if (error?.code === 'otp_expired') {
                setError('That code is invalid or expired. Check your latest email or request a new code.');
            } else if (error || !data.session) {
                setError('Could not verify your email. Try again.');
            }
            // A verified session opens the existing username screen, then returns to any pending invite.
        } catch {
            setError('Could not verify your email. Try again.');
        } finally {
            setBusy(false);
        }
    };

    const resendCode = async () => {
        if (!supabase || busy) return;
        setBusy(true);
        setError('');
        setNotice('');
        try {
            const { error } = await supabase.auth.resend({ email: confirmedAddress, type: 'signup' });
            if (error?.code === 'over_email_send_rate_limit') {
                setError('Please wait a minute before requesting another code.');
            } else if (error) {
                setError('Could not resend the code. Try again.');
            } else {
                setCode('');
                setNotice('If this account still needs confirmation, a new code is on its way.');
            }
        } catch {
            setError('Could not resend the code. Try again.');
        } finally {
            setBusy(false);
        }
    };

    const changeEmail = () => {
        setConfirmedAddress('');
        setCode('');
        setError('');
        setNotice('');
    };

    return (
        <View style={styles.form}>
            {confirmedAddress ? (
                <>
                    <Text style={styles.text}>Check {confirmedAddress} for a confirmation code. If you already have an account, go back and log in.</Text>
                    <View style={styles.field}>
                        <Text style={styles.text}>Confirmation code</Text>
                        <TextInput accessibilityLabel="Confirmation code" style={styles.input} value={code}
                            onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, 10))}
                            keyboardType="number-pad" autoComplete="one-time-code" editable={!busy} />
                    </View>
                    <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={verifyCode} disabled={busy}>
                        <Text style={styles.buttonText}>{busy ? 'Please wait…' : 'Confirm email'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={resendCode} disabled={busy}>
                        <Text style={styles.secondaryButtonText}>Resend code</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={changeEmail} disabled={busy}>
                        <Text style={styles.secondaryButtonText}>Use a different email</Text>
                    </TouchableOpacity>
                </>
            ) : (
                <>
                    <SignupNameFields styles={styles} firstName={firstName} lastName={lastName}
                        setFirstName={setFirstName} setLastName={setLastName} disabled={busy} />
                    <View style={styles.field}>
                        <Text style={styles.text}>Email</Text>
                        <TextInput accessibilityLabel="Email" style={styles.input} value={email} onChangeText={setEmail}
                            keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} editable={!busy} />
                    </View>
                    <View style={styles.field}>
                        <Text style={styles.text}>Password (at least 8 characters)</Text>
                        <TextInput accessibilityLabel="Password" style={styles.input} value={password} onChangeText={setPassword}
                            secureTextEntry autoComplete="new-password" editable={!busy} />
                    </View>
                    <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} disabled={busy} onPress={() => setGuidelinesVisible(true)}>
                        <Text style={styles.secondaryButtonText}>{guidelinesUnderstood
                            ? 'Review community guidelines' : 'Read community guidelines'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={sendCode} disabled={busy}>
                        <Text style={styles.buttonText}>{busy ? 'Please wait…' : 'Send confirmation code'}</Text>
                    </TouchableOpacity>
                </>
            )}
            {guidelinesVisible ? <SignupGuidelines onDismiss={() => setGuidelinesVisible(false)} onUnderstand={() => {
                setGuidelinesUnderstood(true);
                setGuidelinesVisible(false);
            }} /> : null}
            {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
            {notice ? <Text accessibilityLiveRegion="polite" style={styles.text}>{notice}</Text> : null}
            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={backToLogin} disabled={busy}>
                <Text style={styles.secondaryButtonText}>Back to log in</Text>
            </TouchableOpacity>
        </View>
    );
}
