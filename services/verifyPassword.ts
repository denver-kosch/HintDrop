import type { SupabaseClient } from '@supabase/supabase-js';

type PasswordAuth = Pick<SupabaseClient['auth'], 'signInWithPassword' | 'signOut' | 'dispose'>;

export async function verifyNewPassword(auth: PasswordAuth, email: string, password: string, accountId: string) {
    try {
        const { data, error } = await auth.signInWithPassword({ email, password });
        if (error || !data.session || data.user?.id !== accountId) return false;
        return true;
    } catch {
        return false;
    } finally {
        // This is a separate test session. Never sign out the app's active session.
        try { await auth.signOut({ scope: 'local' }); } catch { /* local client is discarded below */ }
        auth.dispose();
    }
}
