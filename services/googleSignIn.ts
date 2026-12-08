import { prepareAuthPkce } from './authPkce';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { openAuthSessionAsync } from 'expo-web-browser';
import { Platform } from 'react-native';
import { supabase } from './supabaseClient';
import { supabaseKey, supabaseUrl } from './supabaseSettings';

const nativeReturn = 'com.dkosch.hintdrop://auth/callback';
export const googleSignInEnabled = process.env.EXPO_PUBLIC_HINTDROP_EMAIL_ONLY !== '1';
export const isExpoGo = Platform.OS !== 'web' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const errorKeys = ['error', 'error_code', 'error_description'];
const hasGoogleError = (params: URLSearchParams) => errorKeys.some(key => params.has(key));

const finishGoogleSignIn = async (callback: URL) => {
    if (!supabase) return;
    if (hasGoogleError(callback.searchParams) || hasGoogleError(new URLSearchParams(callback.hash.slice(1)))) {
        throw new Error('Google sign-in was not completed. Please try again.');
    }

    const code = callback.searchParams.get('code');
    if (!code) throw new Error('Google did not finish signing you in. Please try again.');

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw new Error('That sign-in could not be verified. Please start again.');
};

export const finishGoogleOnWeb = () => {
    if (!googleSignInEnabled || !supabase || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const callback = new URL(window.location.href);
    const errorInHash = hasGoogleError(new URLSearchParams(callback.hash.slice(1)));
    if (callback.pathname !== '/' || !(callback.searchParams.has('code') || hasGoogleError(callback.searchParams) || errorInHash)) return;

    // Remove OAuth data from the address bar before exchanging the code.
    const cleanUrl = new URL(callback);
    for (const key of ['code', ...errorKeys]) cleanUrl.searchParams.delete(key);
    window.history.replaceState(window.history.state, '', cleanUrl.pathname + cleanUrl.search);
    return finishGoogleSignIn(callback);
};

export const signInWithGoogle = async () => {
    if (!googleSignInEnabled || !supabase || !supabaseUrl || !supabaseKey) return;
    const web = Platform.OS === 'web';
    if (isExpoGo) {
        throw new Error('Google sign-in needs a Kindwink development build. Expo Go cannot open the return link.');
    }

    await prepareAuthPkce();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(supabaseUrl + '/auth/v1/settings', {
        headers: { apikey: supabaseKey },
        signal: controller.signal,
    }).catch(() => null).finally(() => clearTimeout(timeout));
    if (!response?.ok) throw new Error('Could not reach the sign-in service. Please try again.');
    const settings = await response.json();
    if (!settings.external?.google) throw new Error('Google sign-in is not enabled for this Kindwink project yet.');
    let redirectTo = nativeReturn;
    if (web) {
        const origin = window.location.origin;
        const isBetaAddress = process.env.EXPO_PUBLIC_HINTDROP_WEB_BETA === '1'
            && origin === process.env.EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN;
        // Supabase matches the configured redirect exactly, including the trailing slash.
        redirectTo = isBetaAddress ? origin : origin + '/';
    }
    const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo,
            skipBrowserRedirect: true,
            queryParams: { prompt: 'select_account' },
        },
    });
    if (error || !data.url) throw new Error('Could not start Google sign-in. Please try again.');
    const authorizeUrl = new URL(data.url);
    if (authorizeUrl.searchParams.get('code_challenge_method') !== 's256') {
        throw new Error('Could not start Google sign-in securely. Please try again.');
    }
    // We navigate ourselves, but Supabase still needs to redirect the browser to Google.
    authorizeUrl.searchParams.delete('skip_http_redirect');

    if (web) {
        window.location.assign(authorizeUrl.toString());
        return;
    }

    const result = await openAuthSessionAsync(authorizeUrl.toString(), nativeReturn);
    if (result.type !== 'success') return;
    if (result.url.split(/[?#]/, 1)[0] !== nativeReturn) {
        throw new Error('Google returned to an unexpected address. Please try again.');
    }
    await finishGoogleSignIn(new URL(result.url));
};
