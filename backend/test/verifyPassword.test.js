import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { verifyNewPassword } from '../../services/verifyPassword.ts';

test('a password check signs into the expected account and revokes only its own session', async () => {
    const user = { id: 'linked-google-account', email: 'user@example.test', app_metadata: { provider: 'google' } };
    const requests = [];
    const client = createClient('https://fixture.example.test', 'test-anon-key', {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        global: { fetch: async (input, options) => {
            const url = new URL(input);
            requests.push([url.pathname, url.search, options.method]);
            if (url.pathname === '/auth/v1/token') {
                assert.equal(url.searchParams.get('grant_type'), 'password');
                assert.deepEqual(JSON.parse(options.body), { email: user.email, password: 'fixture-password', gotrue_meta_security: {} });
                return Response.json({
                    access_token: 'temporary-check-token', refresh_token: 'temporary-refresh-token',
                    expires_in: 3600, token_type: 'bearer', user,
                });
            }
            assert.equal(url.pathname, '/auth/v1/logout');
            assert.equal(url.searchParams.get('scope'), 'local');
            assert.equal(new Headers(options.headers).get('authorization'), 'Bearer temporary-check-token');
            return new Response(null, { status: 204 });
        } },
    });

    assert.equal(await verifyNewPassword(client.auth, user.email, 'fixture-password', user.id), true);
    assert.deepEqual(requests, [
        ['/auth/v1/token', '?grant_type=password', 'POST'],
        ['/auth/v1/logout', '?scope=local', 'POST'],
    ]);
});

test('different accounts, invalid passwords, and network failures are not marked verified', async () => {
    const responses = [
        async () => ({ data: { session: {}, user: { id: 'someone-else' } }, error: null }),
        async () => ({ data: { session: null, user: null }, error: new Error('Invalid login credentials') }),
        async () => { throw new Error('Network unavailable'); },
    ];
    for (const signInWithPassword of responses) {
        let disposed = false;
        const auth = {
            signInWithPassword,
            async signOut(options) { assert.deepEqual(options, { scope: 'local' }); },
            dispose() { disposed = true; },
        };
        assert.equal(await verifyNewPassword(auth, 'user@example.test', 'fixture-password', 'expected-id'), false);
        assert.equal(disposed, true);
    }
});
