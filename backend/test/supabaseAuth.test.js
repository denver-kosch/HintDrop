import assert from 'node:assert/strict';
import test from 'node:test';
import { UniqueConstraintError } from 'sequelize';

process.env.SUPABASE_AUTH_URL = 'https://abcdefghijklmnopqrst.supabase.co';
process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_test_only';

const { User } = await import('../models.js');
const { getSupabaseUser, readSupabaseProfile, createSupabaseProfile } = await import('../api/supabaseAuth.js');
const { requireAuth } = await import('../api/authentication.js');

test('Supabase authentication links only the verified account to its HintDrop profile', async t => {
    const people = {
        first: { id: 'de89a948-d03f-4c8d-9e71-687e345611b6', email: 'first@example.com' },
        second: { id: '2fc28931-1c53-44c9-90f9-f688bdd38da6', email: 'second@example.com' },
    };
    const profiles = new Map();
    const req = (token, body) => ({ headers: { authorization: 'Bearer ' + token }, body });
    const res = { set: () => {} };

    t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(url, process.env.SUPABASE_AUTH_URL + '/auth/v1/user');
        const token = options.headers.Authorization.split(' ')[1];
        const person = people[token] ?? (token === 'unconfirmed' ? people.first : null);
        return person ? Response.json({ ...person, role: 'authenticated',
            email_confirmed_at: token === 'unconfirmed' ? null : '2026-12-04T00:00:00Z' })
            : Response.json({}, { status: 401 });
    });
    t.mock.method(User, 'findOne', async ({ where, attributes }) => {
        const profile = profiles.get(where.auth_user_id);
        return profile ? Object.fromEntries(attributes.map(field => [field, profile[field]])) : null;
    });
    t.mock.method(User, 'create', async fields => {
        if ([...profiles.values()].some(profile => profile.username === fields.username)) {
            throw new UniqueConstraintError({ fields: { username: fields.username } });
        }
        const profile = { ...fields, id: profiles.size + 1 };
        profiles.set(fields.auth_user_id, profile);
        return profile;
    });

    await assert.rejects(getSupabaseUser(req('bad')), { status: 401 });
    await assert.rejects(getSupabaseUser(req('unconfirmed')), { status: 401 });
    assert.equal((await readSupabaseProfile(req('first'), res)).content.profile, null);

    let pendingError;
    await requireAuth(req('first'), res, error => { pendingError = error; });
    assert.equal(pendingError.status, 403);
    await assert.rejects(createSupabaseProfile(req('first', { username: 'invalid-' }), res), { status: 400 });

    const { content: { profile } } = await createSupabaseProfile(req('first', {
        username: 'Gift_Giver', auth_user_id: people.second.id, email: 'forged@example.com',
    }), res);
    assert.equal(profile.username, 'gift_giver');
    assert.equal(profile.email, people.first.email);
    assert.equal(profile.password_hash, undefined);
    assert.equal(profile.auth_user_id, undefined);
    assert.equal(profiles.get(people.first.id).password_hash, null);
    assert.equal((await readSupabaseProfile(req('second'), res)).content.profile, null);
    await assert.rejects(createSupabaseProfile(req('second', { username: 'gift_giver' }), res), { status: 409 });
    assert.equal((await createSupabaseProfile(req('first', { username: 'another_name' }), res)).content.profile.username, 'gift_giver');

    const signedIn = req('first');
    await requireAuth(signedIn, res, error => assert.equal(error, undefined));
    assert.deepEqual(signedIn.user, { id: 1 });

    profiles.get(people.first.id).suspended_at = new Date();
    await assert.rejects(readSupabaseProfile(req('first'), res), { status: 403, code: 'ACCOUNT_SUSPENDED' });
    await assert.rejects(createSupabaseProfile(req('first', { username: 'another_name' }), res),
        { status: 403, code: 'ACCOUNT_SUSPENDED' });
    const suspended = req('first');
    await requireAuth(suspended, res, error => assert.equal(error.code, 'ACCOUNT_SUSPENDED'));
    assert.equal(suspended.user, undefined);

    profiles.get(people.first.id).suspended_at = null;
    await requireAuth(suspended, res, error => assert.equal(error, undefined));
    assert.deepEqual(suspended.user, { id: 1 });
});
