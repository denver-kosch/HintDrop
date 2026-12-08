import PasswordReset, { type PasswordSaveResult } from '@/components/passwordReset';
import { SignupGuidelines } from '@/components/communityGuidelines';
import EmailSignup from '@/components/emailSignup';
import SignupNameFields from '@/components/signupNameFields';
import ScreenHeading from '@/components/screenHeading';
import { usePendingInvite } from '@/components/pendingInvite';
import { useState, useCallback } from 'react';
import apiCall from '@/services/apiCall';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, ScrollView, Platform, Alert, Image, ActivityIndicator, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { AuthResponse, LoginPageProps, RegisterPageProps } from '@/types';
import { useLoginStyles } from '@/styles';
import useAvailabilityCheck, { getUsernameIssue, getUsernameMessage } from '@/hooks/useAvailablityCheck';
import UsernameStatusIndicator from '@/components/UsernameStatusIndicator';
import { login } from '@/services/storeFuncs';
import { useToken } from '@/hooks/storeHooks';
import { useAppNavigation } from '@/hooks/appNav';
import EmailStatusIndicator from '@/components/emailStatusIndicator';
import { supabase } from '@/services/supabaseClient';
import { googleSignInEnabled, isExpoGo, signInWithGoogle } from '@/services/googleSignIn';

type LoginContentsProps = LoginPageProps & {
    initialEmail: string;
    passwordReset?: PasswordSaveResult;
    onForgotPassword: (email: string) => void;
};

const LoginContents = ({ styles, onSignedIn, initialEmail, passwordReset, onForgotPassword }: LoginContentsProps) => {
    const [email, setEmail] = useState(initialEmail);
    const [password, setPassword] = useState('');

    const colorScheme = useColorScheme();
    const [emailBusy, setEmailBusy] = useState(false);
    const [emailError, setEmailError] = useState('');
    const [googleBusy, setGoogleBusy] = useState(false);
    const [googleError, setGoogleError] = useState('');

    const handleGoogleSignIn = async () => {
        if (isExpoGo) {
            Alert.alert('Google sign-in preview', 'Use email to sign in here. You can test Google sign-in in the web preview.');
            return;
        }
        setGoogleBusy(true);
        setGoogleError('');
        try {
            await signInWithGoogle();
        } catch (error) {
            setGoogleError(error instanceof Error ? error.message : 'Could not sign in with Google.');
        } finally {
            setGoogleBusy(false);
        }
    };

    const handleSubmit = async () => {
        if (supabase) {
            setEmailBusy(true);
            setEmailError('');
            try {
                const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
                if (error) throw error;
                setPassword('');
            } catch (error) {
                setEmailError(error instanceof Error ? error.message : 'Could not sign in.');
            } finally {
                setEmailBusy(false);
            }
            return;
        }

        await apiCall<AuthResponse>('auth/login', { body: { email, password }, method: 'POST', auth: false })
            .then(response => {
                setEmail('');
                setPassword('');
                login(response);
                onSignedIn();
        }).catch(err => {
            console.error("Login error:", err);
            Alert.alert("Login Error", err.message || 'An error occurred during login');
        });
    };

    return (
        <View style={styles.form}>
            {passwordReset ? <Text accessibilityLiveRegion="polite" style={styles.text}>{passwordReset === 'verified' ? 'Password updated and verified. Log in with your new password.'
                : 'Password saved, but email sign-in could not be verified. Try your new password below.'}</Text> : null}
            <View style={styles.field}>
                <Text style={styles.text}>Email</Text>
                <TextInput
                    style={styles.input}
                    keyboardType="email-address"
                    accessibilityLabel="Email"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                />
            </View>
            <View style={styles.field}>
                <Text style={styles.text}>Password</Text>
                <TextInput
                    style={styles.input}
                    secureTextEntry
                    accessibilityLabel="Password"
                    value={password}
                    onChangeText={setPassword}
                />
            </View>
            {emailError ? <Text accessibilityRole="alert" style={styles.errorText}>{emailError}</Text> : null}
            <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={handleSubmit} disabled={googleBusy || emailBusy}>
                <Text style={styles.buttonText}>Log in</Text>
            </TouchableOpacity>
            {supabase ? (
                <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton}
                    onPress={() => onForgotPassword(email)} disabled={googleBusy || emailBusy}>
                    <Text style={styles.secondaryButtonText}>Forgot password?</Text>
                </TouchableOpacity>
            ) : null}
            {googleSignInEnabled && (supabase || isExpoGo) ? (
                <>
                    <View style={styles.socialButtons}>
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={isExpoGo ? 'Google sign-in preview' : 'Sign in with Google'}
                            style={styles.googleButton} onPress={handleGoogleSignIn}
                            disabled={googleBusy || emailBusy} accessibilityState={{ busy: googleBusy, disabled: googleBusy || emailBusy }}>
                            {googleBusy ? <ActivityIndicator /> : (
                                <Image accessible={false} resizeMode="contain" style={styles.googleButtonImage}
                                    source={colorScheme === 'dark' ? require('@/assets/images/google-signin-dark.png')
                                        : require('@/assets/images/google-signin-light.png')} />
                            )}
                        </TouchableOpacity>
                    </View>
                    {googleError ? <Text accessibilityRole="alert" style={styles.errorText}>{googleError}</Text> : null}
                </>
            ) : null}
        </View>
    );
};

const RegisterContents = ({ styles, onSignedIn, setIsLogin }: RegisterPageProps) => {
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [guidelinesVisible, setGuidelinesVisible] = useState(false);
    const [guidelinesUnderstood, setGuidelinesUnderstood] = useState(false);
    const [emailStatus, isEmailValid] = useAvailabilityCheck(email, {field: 'email'});
    const [usernameStatus, isUsernameValid] = useAvailabilityCheck(username, {field: 'username'});

    const trimAndSet = (un: string) => setUsername(un.trim().toLocaleLowerCase());

    const handleSubmit = async () => {
        if (!firstName.trim()) {
            Alert.alert('Enter your first name');
            return;
        }
        if (!isUsernameValid) {
            Alert.alert('Check username', getUsernameMessage(getUsernameIssue(username) ?? usernameStatus) ?? 'Please wait for the availability check.');
            return;
        }
        
        if (!isEmailValid) {
            Alert.alert('Email must be a valid format and available');
            return;
        }
        
        if (!guidelinesUnderstood) {
            setGuidelinesVisible(true);
            return;
        }

        await apiCall<AuthResponse>('auth/register', { body: { email, username, password, first_name: firstName.trim(), last_name: lastName.trim() }, method: 'POST', auth: false })
            .then(response => {
                setEmail('');
                setFirstName('');
                setLastName('');
                setUsername('');
                setPassword('');
                setIsLogin(true);
                login(response);
                onSignedIn();
            }).catch(err => {
                console.error("Registration error:", err);
                Alert.alert("Registration Error", err.message || 'An error occurred during registration');
            });
    };

    return (
        <View style={styles.form}>
            <SignupNameFields styles={styles} firstName={firstName} lastName={lastName}
                setFirstName={setFirstName} setLastName={setLastName} />
            <View style={styles.field}>
                <Text style={styles.text}>Email</Text>
                <TextInput
                    style={styles.input}
                    keyboardType="email-address"
                    accessibilityLabel="Email"
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                />
                <EmailStatusIndicator status={emailStatus} />
            </View>
            <View style={styles.field}>
                <Text style={styles.text}>Username:</Text>
                <TextInput
                    style={styles.input}
                    accessibilityLabel="Username"
                    value={username}
                    onChangeText={trimAndSet}
                    autoCapitalize="none"
                    autoCorrect={false}
                />
                <UsernameStatusIndicator status={usernameStatus} />
            </View>
            <View style={styles.field}>
                <Text style={styles.text}>Password</Text>
                <TextInput
                    style={styles.input}
                    secureTextEntry
                    accessibilityLabel="Password"
                    value={password}
                    onChangeText={setPassword}
                />
            </View>
            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => setGuidelinesVisible(true)}>
                <Text style={styles.secondaryButtonText}>{guidelinesUnderstood ? 'Review community guidelines' : 'Read community guidelines'}</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={handleSubmit}>
                <Text style={styles.buttonText}>Register</Text>
            </TouchableOpacity>
            {guidelinesVisible ? <SignupGuidelines onDismiss={() => setGuidelinesVisible(false)} onUnderstand={() => {
                setGuidelinesUnderstood(true);
                setGuidelinesVisible(false);
            }} /> : null}
        </View>
    );
};


const LoginPage = () => {
    const token = useToken();
    const styles = useLoginStyles();
    const navigation = useAppNavigation();
    const [isLogin, setIsLogin] = useState(true);
    const [resettingPassword, setResettingPassword] = useState(false);
    const [loginEmail, setLoginEmail] = useState('');
    const [passwordReset, setPasswordReset] = useState<PasswordSaveResult>();

    const fromGuide = useRoute().name === 'GuideLogin';
    const { token: invite } = usePendingInvite();

    useFocusEffect(useCallback(() => {
        if (token && !fromGuide) navigation.navigate("Main", { screen: "Home" });
    }, [token, fromGuide, navigation]));

    const onSignedIn = () => {
        if (fromGuide) navigation.goBack();
        else navigation.navigate("Main", { screen: "Home" });
    };

    const switchPage = () => {
        setPasswordReset(undefined);
        setIsLogin(!isLogin);
    };

    const openPasswordReset = (email: string) => {
        setLoginEmail(email);
        setPasswordReset(undefined);
        setResettingPassword(true);
    };

    const backFromPasswordReset = (email: string, reset?: PasswordSaveResult) => {
        setLoginEmail(email);
        setPasswordReset(reset);
        setResettingPassword(false);
    };

    const title = resettingPassword ? 'Reset your password' : isLogin ? 'Welcome back' : 'Create an account';
    const subtitle = resettingPassword ? "We'll use an email code to verify it's you."
        : isLogin ? 'Log in to pick up where you left off.' : "Save gift ideas and share them when you're ready.";

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <KeyboardAvoidingView
                style={styles.container}
                behavior={Platform.OS === "ios" ? "padding" : "height"}
            >
                <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                    <View style={styles.authStack}>
                        <ScreenHeading title={title} glyph="brand" subtitle={subtitle} />
                        {resettingPassword ? <PasswordReset initialEmail={loginEmail} backToLogin={backFromPasswordReset} />
                            : isLogin ? <LoginContents styles={styles} onSignedIn={onSignedIn} initialEmail={loginEmail}
                                passwordReset={passwordReset} onForgotPassword={openPasswordReset} />
                            : supabase ? <EmailSignup backToLogin={switchPage} />
                            : <RegisterContents styles={styles} onSignedIn={onSignedIn} setIsLogin={setIsLogin} />}
                        {!resettingPassword && (isLogin || !supabase) ? (
                            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={switchPage}>
                                <Text style={styles.secondaryButtonText}>{isLogin ? 'Create an account' : 'Back to log in'}</Text>
                            </TouchableOpacity>
                        ) : null}
                        {!resettingPassword && isLogin ? (
                            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton}
                                onPress={() => navigation.navigate('CommunityGuidelines')}>
                                <Text style={styles.secondaryButtonText}>Community guidelines</Text>
                            </TouchableOpacity>
                        ) : null}
                        {Platform.OS === 'web' && process.env.EXPO_PUBLIC_HINTDROP_WEB_BETA === '1' ? (
                            <TouchableOpacity accessibilityRole="link" style={styles.secondaryButton}
                                onPress={() => window.open('/privacy/', '_blank', 'noopener,noreferrer')}>
                                <Text style={styles.secondaryButtonText}>Privacy notice</Text>
                            </TouchableOpacity>
                        ) : null}
                        {fromGuide ? (
                            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => navigation.goBack()}>
                                <Text style={styles.secondaryButtonText}>{invite ? 'Back to invite' : 'Back to the guide'}</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

export default LoginPage;
