import assert from 'node:assert/strict';
import test from 'node:test';
import { testflightConfig } from '../../scripts/testflightConfig.cjs';

const fixture = {
    EXPO_PUBLIC_HINTDROP_API_ORIGIN: 'https://api.example.com',
    EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN: 'https://lists.example.com',
    EXPO_PUBLIC_HINTDROP_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
    EXPO_PUBLIC_HINTDROP_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
    EXPO_PUBLIC_HINTDROP_EMAIL_ONLY: '1',
};

test('TestFlight config accepts separate public API and invite origins', () => {
    assert.deepEqual(testflightConfig(fixture), { api: 'https://api.example.com', invite: 'https://lists.example.com' });
});

test('TestFlight rejects local addresses, Tailscale, and an API URL with embedded credentials', () => {
    for (const origin of ['http://localhost:3317', 'https://127.0.0.1', 'https://192.168.1.15',
        'https://nas.internal', 'https://nas.tailnet.ts.net', 'https://name:pw@api.example.com',
        'https://api.example.com/admin']) {
        assert.throws(() => testflightConfig({ ...fixture, EXPO_PUBLIC_HINTDROP_API_ORIGIN: origin }), /public HTTPS origin/);
    }
});

test('TestFlight rejects mixed environments, secret keys, and an enabled local preview', () => {
    assert.throws(() => testflightConfig({ ...fixture, EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN: fixture.EXPO_PUBLIC_HINTDROP_API_ORIGIN }), /separate origins/);
    assert.throws(() => testflightConfig({ ...fixture, EXPO_PUBLIC_HINTDROP_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_fixture' }), /publishable key/);
    assert.throws(() => testflightConfig({ ...fixture, EXPO_PUBLIC_HINTDROP_EMAIL_ONLY: '0' }), /email\/password only/);
    assert.throws(() => testflightConfig({ ...fixture, EXPO_PUBLIC_HINTDROP_PHONE_PREVIEW: '1' }), /local phone-preview/);
});
