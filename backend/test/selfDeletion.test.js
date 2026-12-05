import assert from 'node:assert/strict';
import test from 'node:test';
import { mountSelfDeletionRoutes } from '../api/selfDeletion.js';

test('self-deletion trusts the authenticated account, not request-supplied IDs or email', async () => {
    const rootId = '11111111-1111-1111-1111-111111111111';
    const authId = '22222222-2222-2222-2222-222222222222';
    const routes = {};
    const app = Object.fromEntries(['get', 'post', 'delete'].map(method => [method,
        (path, _auth, handler) => { routes[method + ' ' + path] = handler; },
    ]));
    let staff = false;
    let codeOwner = authId;
    let staged = false;
    let deleted = false;
    let photosCleaned = false;
    const authCalls = [];
    const db = {
        async transaction(fn) { return fn({}); },
        async query(sql, { bind }) {
            if (sql.includes('select u.auth_user_id')) {
                assert.deepEqual(bind, [12]);
                return [{ auth_user_id: authId, username: 'gift_tester', staff }];
            }
            if (sql.includes('returning target_user_id')) {
                assert.deepEqual(bind, [12, 12, 'gift_tester']);
                staged = true;
                return [{ target_user_id: 12 }];
            }
            if (sql.includes('from public.admin_audit')) {
                assert.deepEqual(bind, [12]);
                return deleted ? [{ id: 1 }] : [];
            }
            assert.fail('Unexpected database query');
        },
    };

    mountSelfDeletionRoutes(app, {
        requireAuth() {}, enabled: true, superadminId: rootId, db,
        async requestAuth(path, payload) {
            authCalls.push([path, payload]);
            if (path === 'verify' && payload.token !== '123456') return new Response(null, { status: 403 });
            return Response.json({ user: { id: codeOwner } });
        },
        async deleteAuthUser(id) {
            assert.ok(staged);
            assert.equal(id, authId);
            deleted = true;
        },
        async cleanupPhotos() { photosCleaned = true; },
    });

    const call = (route, body) => {
        const req = { authAccount: { id: authId, email: 'actual@example.test' }, user: { id: 12 }, body };
        let status;
        return new Promise(resolve => {
            routes[route](req, {
                set(name, value) { assert.deepEqual([name, value], ['Cache-Control', 'private, no-store']); },
                status(value) { status = value; return this; },
                json(data) { resolve({ status, data }); },
            });
        });
    };
    const deleteRoute = 'delete /users/me';

    assert.equal((await call('get /users/me/deletion')).data.available, true);
    staff = true;
    assert.equal((await call('get /users/me/deletion')).data.available, false);
    assert.equal((await call('post /users/me/deletion-code')).status, 409);
    staff = false;
    assert.equal((await call('post /users/me/deletion-code', { email: 'other@example.test' })).status, 200);
    assert.deepEqual(authCalls[0], ['otp', { email: 'actual@example.test', create_user: false }]);
    assert.equal((await call(deleteRoute, { username: 'another_user', code: '123456' })).status, 400);
    assert.equal(authCalls.length, 1);
    assert.equal((await call(deleteRoute, { username: 'gift_tester', code: '000000' })).status, 400);
    codeOwner = rootId;
    assert.equal((await call(deleteRoute, { username: 'gift_tester', code: '123456' })).status, 400);
    assert.equal(staged, false);
    codeOwner = authId;
    assert.equal((await call(deleteRoute, {
        username: 'gift_tester', code: '123456', id: 99, email: 'other@example.test',
    })).status, 200);
    assert.deepEqual(authCalls.at(-1), ['verify', { email: 'actual@example.test', token: '123456', type: 'email' }]);
    assert.ok(deleted && photosCleaned);
});
