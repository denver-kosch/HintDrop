import ScreenHeading from '@/components/screenHeading';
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
import { isExpoGo, signInWithGoogle } from '@/services/googleSignIn';

const LoginContents = ({ styles, onSignedIn }: LoginPageProps) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');

    const colorScheme = useColorScheme();
    const [emailBusy, setEmailBusy] = useState(false);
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
            try {
                const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
                if (error) throw error;
                setPassword('');
            } catch (error) {
                Alert.alert('Login error', error instanceof Error ? error.message : 'Could not sign in.');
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
            <View style={styles.field}>
                <Text style={styles.text}>Email:</Text>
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
                <Text style={styles.text}>Password:</Text>
                <TextInput
                    style={styles.input}
                    secureTextEntry
                    accessibilityLabel="Password"
                    value={password}
                    onChangeText={setPassword}
                />
            </View>
            <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={handleSubmit} disabled={googleBusy || emailBusy}>
                <Text style={styles.buttonText}>Login</Text>
            </TouchableOpacity>
            {supabase || isExpoGo ? (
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
    const [email, setEmail] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [emailStatus, isEmailValid] = useAvailabilityCheck(email, {field: 'email'});
    const [usernameStatus, isUsernameValid] = useAvailabilityCheck(username, {field: 'username'});

    const trimAndSet = (un: string) => setUsername(un.trim().toLocaleLowerCase());

    const handleSubmit = async () => {
        if (!isUsernameValid) {
            Alert.alert('Check username', getUsernameMessage(getUsernameIssue(username) ?? usernameStatus) ?? 'Please wait for the availability check.');
            return;
        }
        
        if (!isEmailValid) {
            Alert.alert('Email must be a valid format and available');
            return;
        }
        
        await apiCall<AuthResponse>('auth/register', { body: { email, username, password }, method: 'POST', auth: false })
            .then(response => {
                setEmail('');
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
            <View style={styles.field}>
                <Text style={styles.text}>Email:</Text>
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
                <Text style={styles.text}>Password:</Text>
                <TextInput
                    style={styles.input}
                    secureTextEntry
                    accessibilityLabel="Password"
                    value={password}
                    onChangeText={setPassword}
                />
            </View>
            <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={handleSubmit}>
                <Text style={styles.buttonText}>Register</Text>
            </TouchableOpacity>
        </View>
    );
};


const LoginPage = () => {
    const token = useToken();
    const styles = useLoginStyles();
    const navigation = useAppNavigation();
    const [isLogin, setIsLogin] = useState(true);

    const fromGuide = useRoute().name === 'GuideLogin';

    useFocusEffect(useCallback(() => {
        if (token && !fromGuide) navigation.navigate("Main", { screen: "Home" });
    }, [token, fromGuide, navigation]));

    const onSignedIn = () => {
        if (fromGuide) navigation.goBack();
        else navigation.navigate("Main", { screen: "Home" });
    };

    const switchPage = () => setIsLogin(!isLogin);

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <KeyboardAvoidingView
                style={styles.container}
                behavior={Platform.OS === "ios" ? "padding" : "height"}
            >
                <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                    <View style={styles.authStack}>
                        <ScreenHeading title={isLogin ? 'Welcome back' : 'Create an account'} glyph="drop"
                            subtitle={isLogin ? 'Log in to pick up where you left off.' : "Save gift ideas and share them when you're ready."} />
                        {isLogin ? <LoginContents styles={styles} onSignedIn={onSignedIn} />
                            : <RegisterContents styles={styles} onSignedIn={onSignedIn} setIsLogin={setIsLogin} />}
                        {supabase ? <Text style={styles.text}>Use Google or a confirmed HintDrop Dev email account.</Text> : (
                            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={switchPage}>
                                <Text style={styles.secondaryButtonText}>{isLogin ? 'Create an account' : 'Back to log in'}</Text>
                            </TouchableOpacity>
                        )}
                        {fromGuide ? (
                            <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={() => navigation.goBack()}>
                                <Text style={styles.secondaryButtonText}>Back to the guide</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

export default LoginPage;
