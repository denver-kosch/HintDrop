import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import jwt from 'jsonwebtoken';
import { ApiError, handleError } from '../functions.js';
import { mountAdminRoutes } from '../api/admin.js';
import { User, sequelize } from '../models.js';

assert.equal(process.env.DB_NAME, 'hintdrop_feedback_test', 'Use a disposable database.');
assert.equal(process.env.SERVER_HOST, '127.0.0.1');
assert.equal(process.env.SUPABASE_AUTH_URL, '');

const origin = 'http://127.0.0.1:' + process.env.SERVER_PORT;
const rootId = '00000000-0000-0000-0000-000000000001';
const testerId = '00000000-0000-0000-0000-000000000002';
let adminServer;
let adminOrigin;
let tester;
const call = async (url, status, { token, method = 'GET', body } = {}) => {
    const response = await fetch(url, {
        method,
        headers: {
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body && JSON.stringify(body), signal: AbortSignal.timeout(5000),
    });
    const result = await response.json();
    assert.equal(response.status, status, method + ' ' + url + ': ' + JSON.stringify(result));
    return result;
};
const post = (token, category, message, status) =>
    call(origin + '/feedback', status, { method: 'POST', token, body: { category, message } });

try {
    const staff = await User.create({ username: 'feedback-admin', email: 'staff@example.test', password_hash: 'unused' });
    tester = await User.create({ username: 'feedback-tester', email: 'tester@example.test', password_hash: 'unused' });
    const token = jwt.sign({ id: tester.id }, process.env.SECRET);

    await post(undefined, 'bug', 'Unauthorized', 401);
    await post(token, 'invalid', 'Bad category', 400);
    await post(token, 'suggestion', '   ', 400);
    await post(token, 'suggestion', 'x'.repeat(1501), 400);
    await post(token, 'confusing', '  The save button surprised me.  ', 201);
    const submissions = await Promise.all(Array.from({ length: 5 }, () => fetch(origin + '/feedback', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: 'bug', message: 'Concurrent submission.' }),
        signal: AbortSignal.timeout(5000),
    })));
    assert.deepEqual(submissions.map(response => response.status).sort(), [201, 201, 201, 201, 429]);

    // The development backend intentionally has no admin dashboard. Exercise the same
    // admin router and permission check over HTTP with a stubbed identity provider.
    await sequelize.query(`
        alter table public.users add column auth_user_id uuid, add column suspended_at timestamptz,
            add column suspended_until timestamptz;
        create table public.admin_grants (user_id integer primary key);
    `);
    await sequelize.query('update public.users set auth_user_id = $1 where id = $2', { bind: [rootId, staff.id] });
    await sequelize.query('update public.users set auth_user_id = $1 where id = $2', { bind: [testerId, tester.id] });
    const app = express();
    app.use(express.json());
    mountAdminRoutes(app, {
        superadminId: rootId, db: sequelize,
        verifyUser: req => {
            const key = req.headers.authorization;
            if (key === 'Bearer staff') return { id: rootId };
            if (key === 'Bearer tester') return { id: testerId };
            throw new ApiError(401, 'Sign in first.');
        },
    });
    app.use((error, _req, res, _next) => handleError(error, res));
    adminServer = app.listen(0, '127.0.0.1');
    await once(adminServer, 'listening');
    adminOrigin = 'http://127.0.0.1:' + adminServer.address().port + '/admin/api/feedback';
    await call(adminOrigin, 401);
    await call(adminOrigin, 403, { token: 'tester' });
    const queue = (await call(adminOrigin, 200, { token: 'staff' })).feedback;
    assert.equal(queue.length, 5);
    const first = queue.find(item => item.category === 'confusing');
    assert.equal(first.message, 'The save button surprised me.');
    assert.equal(first.username, tester.username);
    assert(!Object.hasOwn(first, 'email'));
    const review = { token: 'staff', method: 'PATCH', body: { reviewed: true } };
    await call(adminOrigin + '/' + first.id, 403, { ...review, token: 'tester' });
    await call(adminOrigin + '/' + first.id, 200, review);
    await call(adminOrigin + '/' + first.id, 404, review);
    assert.equal((await call(adminOrigin, 200, { token: 'staff' })).feedback.length, 4);
    const [reviewed] = (await call(adminOrigin + '?status=reviewed', 200, { token: 'staff' })).feedback;
    assert.equal(reviewed.id, first.id);
    assert(reviewed.reviewed_at);
    assert.equal((await call(adminOrigin + '?before=' + queue[1].id, 200, { token: 'staff' })).feedback.length, 2);
    console.log('Feedback smoke test passed: signed-in submission, input validation, concurrent rate limiting, admin authorization, review, and cursor.');
} finally {
    if (adminServer) await new Promise(resolve => adminServer.close(resolve));
    await sequelize.close();
}
