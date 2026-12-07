import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import express from 'express';

assert.equal(process.env.DB_NAME, 'hintdrop_suspension_test', 'Use a disposable database.');
assert.ok(process.env.DB_HOST?.startsWith('/'), 'Use a local Unix socket.');
const { sequelize: db } = await import('../models.js');
const { mountAdminRoutes } = await import('../api/admin.js');
const { ApiError, handleError } = await import('../functions.js');

const root = '00000000-0000-0000-0000-000000000001';
const staff = '00000000-0000-0000-0000-000000000002';
const user = '00000000-0000-0000-0000-000000000003';
const legacy = '00000000-0000-0000-0000-000000000004';
const migrate = name => db.query(readFileSync(new URL('../../supabase/migrations/' + name, import.meta.url), 'utf8'));
let server;
try {
    await db.query(`
        create role anon;
        create role authenticated;
        create schema auth;
        create table auth.identities (
            id integer, user_id uuid, provider text, identity_data jsonb, last_sign_in_at timestamptz
        );
        create table public.users (
            id integer primary key, auth_user_id uuid, username text, email text, created_at timestamptz default now(),
            has_pfp boolean, pfp_version integer, first_name text, last_name text
        );
    `);
    await db.query(`
        insert into public.users (id, auth_user_id, username) values
            (1, $1, 'owner'), (2, $2, 'staff'), (3, $3, 'member'), (4, $4, 'legacy');
    `, { bind: [root, staff, user, legacy] });
    await migrate('20261205152500_add_admin_dashboard.sql');
    await migrate('20261205154300_add_account_suspensions.sql');
    await db.query('update public.users set suspended_at = now() where id = 4');
    await migrate('20261207185400_add_suspension_terms.sql');
    await db.query('insert into public.admin_grants (user_id) values (2)');

    const app = express();
    app.use(express.json());
    mountAdminRoutes(app, {
        db, superadminId: root,
        verifyUser: req => {
            const id = req.headers.authorization?.slice(7);
            if (![root, staff, user, legacy].includes(id)) throw new ApiError(401, 'Sign in first.');
            return { id };
        },
    });
    app.use((error, _req, res, _next) => handleError(error, res));
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port + '/admin/api/';
    const call = async (path, token, expected, body) => {
        const response = await fetch(origin + path, {
            method: body ? 'PATCH' : 'GET',
            headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: body && JSON.stringify(body), signal: AbortSignal.timeout(5000),
        });
        const data = await response.json();
        assert.equal(response.status, expected, path + ': ' + JSON.stringify(data));
        return data;
    };
    const suspend = (id, token, term, expected = 200) =>
        call('accounts/' + id + '/suspension', token, expected, { suspended: true, term });
    const restore = (id, token, expected = 200) =>
        call('accounts/' + id + '/suspension', token, expected, { suspended: false });
    const ids = async query => (await call('accounts?' + query, root, 200)).accounts.map(account => account.id).sort();

    assert.equal((await call('me', root, 200)).supportsSuspensionTerms, true);
    assert.deepEqual(await ids('role=user&status=suspended'), [4]);
    assert.deepEqual(await ids('role=user&status=active'), [3]);
    assert.deepEqual(await ids('role=superadmin&status=active'), [1]);
    assert.deepEqual(await ids('role=admin&status=active'), [2]);
    await call('accounts?status=bogus', root, 400);
    await suspend(3, user, '1-week', 403);
    await suspend(1, staff, '1-week', 409);
    await suspend(2, staff, '1-week', 403);
    await suspend(3, staff, 'bogus', 400);
    const week = await suspend(3, staff, '1-week');
    assert.equal(Date.parse(week.suspended_until) - Date.parse(week.suspended_at), 7 * 86400000);
    assert.deepEqual(await ids('role=user&status=suspended&q=mem'), [3]);
    await restore(3, staff, 403);

    // Move the suspension into the past without a restore call or a scheduled job.
    await db.query("update public.users set suspended_at = now() - interval '8 days', suspended_until = now() - interval '1 day' where id = 3");
    assert.deepEqual(await ids('role=user&status=suspended'), [4]);
    assert.deepEqual(await ids('role=user&status=active'), [3]);
    const month = await suspend(2, root, '30-days');
    assert.equal(Date.parse(month.suspended_until) - Date.parse(month.suspended_at), 30 * 86400000);
    assert.equal(month.adminRemoved, true);
    assert.equal(month.role, 'user');
    await call('me', staff, 403);
    const restored = await restore(2, root);
    assert.equal(restored.suspended_at, null);
    assert.equal(restored.suspended_until, null);
    await call('me', staff, 403); // Restoring access does not restore a revoked grant.
    const indefinite = await suspend(3, root, 'indefinite');
    assert.ok(indefinite.suspended_at);
    assert.equal(indefinite.suspended_until, null);
    assert.deepEqual(await ids('role=suspended'), [3, 4]);
    await restore(4, root);
    assert.deepEqual(await ids('role=suspended'), [3]);
    console.log('Suspension smoke test passed: both terms, expiry, access restoration, revoked roles, and combined filters.');
} finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await db.close();
}
