import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Platform } from 'react-native';
import { isInvitePath, isInviteToken, readInviteLink } from '@/services/inviteLinks';

const storageKey = 'hintdrop.pendingInvite';
const InviteContext = createContext({ token: null as string | null, setToken: (_token: string | null) => {} });

export const usePendingInvite = () => useContext(InviteContext);

export default function PendingInviteProvider({ children }: { children: ReactNode }) {
    const [token, updateToken] = useState<string | null>(null);
    const [ready, setReady] = useState(false);

    const setToken = (next: string | null) => {
        updateToken(next);
        if (Platform.OS !== 'web' || typeof window === 'undefined') return;
        try {
            if (next) window.sessionStorage.setItem(storageKey, next);
            else window.sessionStorage.removeItem(storageKey);
        } catch {
            // The invitation can still be used without a page reload.
        }
        if (!next && isInvitePath(window.location.pathname)) {
            window.history.replaceState(window.history.state, '', '/');
        }
    };

    useEffect(() => {
        const readLink = (url: string) => {
            const invite = readInviteLink(url);
            if (invite) setToken(invite);
            return invite;
        };

        if (Platform.OS === 'web' && typeof window !== 'undefined') {
            const readWebLink = () => {
                if (readLink(window.location.href)) {
                    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
                    return true;
                }
                return false;
            };
            if (!readWebLink()) {
                try {
                    const saved = window.sessionStorage.getItem(storageKey);
                    if (isInviteToken(saved)) updateToken(saved);
                } catch { /* no saved invite */ }
            }
            setReady(true);
            window.addEventListener('hashchange', readWebLink);
            return () => window.removeEventListener('hashchange', readWebLink);
        }

        let active = true;
        let receivedLink = false;
        const subscription = Linking.addEventListener('url', ({ url }) => {
            if (readLink(url)) receivedLink = true;
        });
        Linking.getInitialURL().then(url => {
            if (active && url && !receivedLink) readLink(url);
        }).catch(() => {}).finally(() => { if (active) setReady(true); });
        return () => { active = false; subscription.remove(); };
    }, []);

    if (!ready) return <ActivityIndicator accessibilityLabel="Opening HintDrop" />;
    return <InviteContext.Provider value={{ token, setToken }}>{children}</InviteContext.Provider>;
}
