import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, AppState, Platform, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import { SignupGuidelines } from '@/components/communityGuidelines';
import { clearSignupGuidelines, understoodSignupGuidelines } from '@/services/signupGuidelines';
import ScreenHeading from '@/components/screenHeading';
import { clearAdminPath } from '@/services/adminPath';
import apiCall, { onAccountSuspended } from '@/services/apiCall';
import { applyProfile, logout, setAuthToken } from '@/services/storeFuncs';
import { supabase } from '@/services/supabaseClient';
import { finishGoogleOnWeb } from '@/services/googleSignIn';
import { useLoginStyles } from '@/styles';
import type { UserProfile } from '@/types';

type ProfileState = { accountId: string; profile?: UserProfile | null; error?: string; suspended?: boolean };

const profileRequest = (session: Session, signal: AbortSignal, username?: string) =>
    apiCall<{ profile: UserProfile | null }>('auth/profile', {
        auth: false,
        headers: { Authorization: 'Bearer ' + session.access_token },
        method: username ? 'POST' : 'GET',
        body: username ? { username } : undefined,
        signal,
    });

export default function SupabaseSessionGate({ children }: { children: ReactNode }) {
    if (!supabase) return <>{children}</>;
    return <SupabaseSession>{children}</SupabaseSession>;
}

const SupabaseSession = ({ children }: { children: ReactNode }) => {
    const styles = useLoginStyles();
    const [session, setSession] = useState<Session | null>();
    const latestSession = useRef<Session | null | undefined>(undefined);
    const [entry, setEntry] = useState<ProfileState>();
    const [retry, setRetry] = useState(0);
    const [username, setUsername] = useState('');
    const [saving, setSaving] = useState(false);
    const saveRequest = useRef<AbortController | undefined>(undefined);
    const [saveError, setSaveError] = useState('');
    const [guidelinesVisible, setGuidelinesVisible] = useState(false);
    const [understoodAccount, setUnderstoodAccount] = useState<string>();
    const accountId = session?.user.id;

    useEffect(() => onAccountSuspended(token => {
        const latest = latestSession.current;
        if (!latest || latest.access_token !== token) return;
        logout();
        setEntry({ accountId: latest.user.id, suspended: true, error: 'Your lists and gifts have been kept.' });
    }), []);
    const [finishingGoogle, setFinishingGoogle] = useState(false);
    const [googleError, setGoogleError] = useState('');

    useEffect(() => {
        const callback = finishGoogleOnWeb();
        if (!callback) return;
        setFinishingGoogle(true);
        callback.catch(error => {
            setGoogleError(error instanceof Error ? error.message : 'Could not sign in with Google.');
        }).finally(() => setFinishingGoogle(false));
    }, []);

    useEffect(() => {
        if (!supabase) return;
        const client = supabase;
        const { data: { subscription } } = client.auth.onAuthStateChange((_event, next) => {
            latestSession.current = next;
            setSession(next);
        });
        const updateRefresh = (state: string) => {
            if (state === 'active') client.auth.startAutoRefresh();
            else client.auth.stopAutoRefresh();
        };
        const appState = Platform.OS === 'web' ? undefined : AppState.addEventListener('change', updateRefresh);
        if (appState) updateRefresh(AppState.currentState ?? 'active');
        return () => {
            subscription.unsubscribe();
            appState?.remove();
            if (appState) client.auth.stopAutoRefresh();
        };
    }, []);

    useEffect(() => {
        logout();
        setEntry(undefined);
        setUsername('');
        setGuidelinesVisible(false);
        setSaveError('');
        setSaving(false);
        const current = latestSession.current;
        if (!accountId || current?.user.id !== accountId) return;

        const controller = new AbortController();
        profileRequest(current, controller.signal).then(({ profile }) => {
            if (controller.signal.aborted || latestSession.current?.user.id !== accountId) return;
            if (profile) {
                applyProfile(profile);
                setAuthToken(latestSession.current.access_token);
            } else if (Platform.OS === 'web') clearAdminPath();
            setEntry({ accountId, profile });
        }).catch(error => {
            if (!controller.signal.aborted && latestSession.current?.user.id === accountId) {
                const suspended = error instanceof Error && 'code' in error && error.code === 'ACCOUNT_SUSPENDED';
                if (suspended && Platform.OS === 'web') clearAdminPath();
                setEntry({ accountId, suspended, error: suspended ? 'Your lists and gifts have been kept.'
                    : error instanceof Error ? error.message : 'Could not load your profile.' });
            }
        });
        return () => {
            controller.abort();
            saveRequest.current?.abort();
            saveRequest.current = undefined;
        };
    }, [accountId, retry]);

    useEffect(() => {
        if (session && entry?.profile && entry.accountId === session.user.id) setAuthToken(session.access_token);
    }, [entry, session]);

    const saveUsername = async () => {
        const current = latestSession.current;
        if (!current || saveRequest.current) return;
        const name = username.trim().toLowerCase();
        if (!/^[a-z0-9_]{5,32}$/.test(name)) {
            setSaveError('Use 5 to 32 letters, numbers, or underscores.');
            return;
        }
        if (understoodAccount !== current.user.id && !understoodSignupGuidelines(current.user.email)) {
            setGuidelinesVisible(true);
            return;
        }
        const controller = new AbortController();
        saveRequest.current = controller;
        setSaving(true);
        setSaveError('');
        try {
            const { profile } = await profileRequest(current, controller.signal, name);
            const latest = latestSession.current;
            if (!profile || controller.signal.aborted || latest?.user.id !== current.user.id) return;
            clearSignupGuidelines();
            setUnderstoodAccount(undefined);
            applyProfile(profile);
            setAuthToken(latest.access_token);
            setEntry({ accountId: latest.user.id, profile });
        } catch (error) {
            if (!controller.signal.aborted) setSaveError(error instanceof Error ? error.message : 'Could not save your username.');
        } finally {
            if (saveRequest.current === controller) {
                saveRequest.current = undefined;
                setSaving(false);
            }
        }
    };

    const cancel = async () => {
        if (!supabase) return;
        clearSignupGuidelines();
        setUnderstoodAccount(undefined);
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) Alert.alert('Could not log out', error.message);
    };

    if (!finishingGoogle && !googleError && session === null && !entry) return <>{children}</>;
    if (!finishingGoogle && !googleError && session && entry?.profile && entry.accountId === accountId) return <>{children}</>;

    const current = entry?.accountId === accountId ? entry : undefined;
    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
                <View style={styles.authStack}>
                    {googleError ? (
                        <>
                            <ScreenHeading title="Couldn't sign in with Google" subtitle={googleError} glyph="user" />
                            <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setGoogleError('')}>
                                <Text style={styles.buttonText}>Back to HintDrop</Text>
                            </TouchableOpacity>
                        </>
                    ) : finishingGoogle || !current ? <ActivityIndicator accessibilityLabel="Checking your sign-in" /> : (
                        <>
                            <ScreenHeading title={current.suspended ? 'Account suspended' : current.error ? 'Could not load your profile' : 'Choose a username'} glyph="user"
                                subtitle={current.error ? undefined : "This is the name friends search for when they share a list with you."} />
                            <View style={styles.form}>
                                {current.error ? (
                                    <>
                                        <Text accessibilityRole="alert" style={styles.errorText}>{current.error}</Text>
                                        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => setRetry(value => value + 1)}>
                                            <Text style={styles.buttonText}>{current.suspended ? 'Check again' : 'Try again'}</Text>
                                        </TouchableOpacity>
                                    </>
                                ) : (
                                    <>
                                        <Text style={styles.text}>Username</Text>
                                        <TextInput accessibilityLabel="Username" style={styles.input} value={username} onChangeText={setUsername}
                                            autoCapitalize="none" autoCorrect={false} maxLength={32} editable={!saving} />
                                        {saveError ? <Text accessibilityRole="alert" style={styles.errorText}>{saveError}</Text> : null}
                                        <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} disabled={saving}
                                            onPress={() => setGuidelinesVisible(true)}>
                                            <Text style={styles.secondaryButtonText}>{(understoodAccount === accountId
                                                || understoodSignupGuidelines(session?.user.email)) ? 'Review community guidelines' : 'Read community guidelines'}</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={saveUsername} disabled={saving}>
                                            <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Continue'}</Text>
                                        </TouchableOpacity>
                                    </>
                                )}
                                <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} onPress={cancel} disabled={saving}>
                                    <Text style={styles.secondaryButtonText}>Log out</Text>
                                </TouchableOpacity>
                            </View>
                        </>
                    )}
                </View>
            </ScrollView>
            {guidelinesVisible ? <SignupGuidelines onDismiss={() => setGuidelinesVisible(false)} onUnderstand={() => {
                setUnderstoodAccount(accountId);
                setGuidelinesVisible(false);
            }} /> : null}
        </SafeAreaView>
    );
};
