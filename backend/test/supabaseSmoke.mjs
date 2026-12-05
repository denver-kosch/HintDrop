import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const ref = process.env.SUPABASE_TEST_PROJECT_REF;
const database = URL.parse(process.env.SUPABASE_TEST_DATABASE_URL || '');
const cert = process.env.SUPABASE_TEST_CA_FILE;
if (!ref || !database || !cert) throw new Error('Fill in .env.supabase.test.local from the example.');
if (!/^[a-z0-9]{20}$/.test(ref) || !['postgres:', 'postgresql:'].includes(database.protocol)
    || !database.hostname.endsWith('.pooler.supabase.com') || database.port !== '5432'
    || database.username !== 'postgres.' + ref || database.pathname !== '/postgres' || !database.password
    || decodeURIComponent(database.password) === 'YOUR_PASSWORD') {
    throw new Error('Use the Session pooler URI for the dev project in Connect, with the database password filled in.');
}

const listener = createServer().listen(0, '127.0.0.1');
await once(listener, 'listening');
const { port } = listener.address();
await new Promise((resolveClose, reject) => listener.close(error => error ? reject(error) : resolveClose()));

const child = spawn(process.execPath, ['backend.js'], {
    cwd: new URL('../', import.meta.url),
    env: {
        ...process.env,
        DB_HOST: database.hostname, DB_PORT: database.port, DB_USER: database.username,
        DB_NAME: 'postgres', DB_PASS: decodeURIComponent(database.password),
        DB_SSL_CA_FILE: resolve(cert), DB_SYNC: 'false',
        SERVER_HOST: '127.0.0.1', SERVER_PORT: String(port), SECRET: randomBytes(32).toString('hex'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
});

let startupIssue = '';
child.on('error', () => { startupIssue = 'Express could not start.'; });
for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {
    const output = String(chunk);
    if (/certificate|self-signed|verify.*issuer/i.test(output)) startupIssue = 'Check the CA certificate.';
    else if (/authentication failed|password authentication|tenant or user/i.test(output)) startupIssue = 'Check the URI and database password.';
    else if (/ENOENT/i.test(output)) startupIssue = 'Check the CA certificate file path.';
});

const base = 'http://127.0.0.1:' + port;
const api = async (method, path, status, { token, body } = {}) => {
    const response = await fetch(base + path, {
        method,
        headers: {
            ...(body ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.status, status, method + ' ' + path + ' did not return ' + status);
    return response.json();
};

const suffix = randomBytes(5).toString('hex');
const password = randomBytes(18).toString('hex');
const accounts = [];
let listId;

const createAccount = async role => {
    const username = 'smoke_' + role + '_' + suffix;
    const email = username + '@example.test';
    const { token } = await api('POST', '/auth/register', 200, { body: { username, email, password } });
    const account = { username, email, token };
    accounts.push(account);
    return account;
};

try {
    let ready = false;
    for (let i = 0; i < 80 && child.pid && child.exitCode === null; i++) {
        const response = await fetch(base + '/gifts/reservations', { signal: AbortSignal.timeout(500) }).catch(() => null);
        if (response?.status === 401) { await response.body?.cancel(); ready = true; break; }
        await delay(250);
    }
    if (!ready) throw new Error('The test API could not connect to Supabase. ' + startupIssue);

    const owner = await createAccount('owner');
    const shopper = await createAccount('shopper');
    const otherShopper = await createAccount('other');
    const { token } = await api('POST', '/auth/login', 200, { body: { email: owner.email, password } });
    owner.token = token;
    ({ listId } = await api('POST', '/lists', 201, { token, body: { name: 'Smoke test ' + suffix, is_shareable: true } }));
    await api('GET', '/lists/' + listId, 404, shopper);

    const inviteRoot = '/lists/' + listId + '/invites';
    await api('POST', inviteRoot, 404, shopper);
    const { invite, token: inviteToken } = await api('POST', inviteRoot, 201, owner);
    const active = await api('GET', inviteRoot, 200, owner);
    assert.equal(active.invites[0].id, invite.id);
    assert.ok(!JSON.stringify(active).includes(inviteToken));
    await api('POST', '/invites/accept', 401, { body: { token: inviteToken } });
    await api('POST', '/invites/accept', 409, { ...owner, body: { token: inviteToken } });
    assert.equal((await api('POST', '/invites/accept', 200, { ...shopper, body: { token: inviteToken } })).listId, listId);
    await api('GET', '/lists/' + listId, 200, shopper);
    await api('POST', '/invites/accept', 404, { ...otherShopper, body: { token: inviteToken } });
    const { invite: revoke, token: revokedToken } = await api('POST', inviteRoot, 201, owner);
    await api('DELETE', inviteRoot + '/' + revoke.id, 200, owner);
    await api('POST', '/invites/accept', 404, { ...otherShopper, body: { token: revokedToken } });

    const { giftId } = await api('POST', '/lists/' + listId + '/gifts', 201, {
        token, body: { name: 'Test gift', price: 12.50, quantity: 1 },
    });
    assert.ok(giftId > 0);
    await api('POST', '/lists/' + listId + '/share', 201, { token, body: { username: otherShopper.username, role: 'editor' } });
    const giftPath = '/gifts/' + giftId;
    await api('PATCH', giftPath + '/purchase', 409, { token: shopper.token, body: { purchased: true } });
    await api('PATCH', giftPath + '/reserve', 200, shopper);
    await api('PATCH', giftPath + '/purchase', 403, { token: owner.token, body: { purchased: true } });
    await api('PATCH', giftPath + '/purchase', 409, { token: otherShopper.token, body: { purchased: true } });
    assert.equal((await api('PATCH', giftPath + '/purchase', 200, { token: shopper.token, body: { purchased: true } })).purchased, true);
    assert.equal((await api('GET', giftPath, 200, shopper)).gift.purchased, true);
    assert.equal((await api('GET', giftPath, 200, otherShopper)).gift.reservation, 'taken');
    assert.equal((await api('GET', giftPath, 200, otherShopper)).gift.purchased, undefined);
    assert.equal((await api('GET', '/lists/' + listId, 200, owner)).gifts[0].purchased, undefined);

    const { gifts } = await api('GET', '/gifts/reservations', 200, shopper);
    assert.deepEqual(gifts.map(gift => gift.id), [giftId]);
    assert.equal(gifts[0].purchased, true);
    const { gift } = await api('GET', '/gifts/' + giftId, 200, owner);
    assert.equal(gift.reservation, undefined);
    assert.equal(gift.reserved_by_user_id, undefined);
    assert.equal(gift.purchased, undefined);

    const { members } = await api('GET', '/lists/' + listId + '/members', 200, owner);
    const membership = members.find(member => member.username === shopper.username);
    assert.ok(membership);
    await api('DELETE', '/lists/' + listId + '/members/' + membership.id, 200, owner);
    await api('GET', '/gifts/' + giftId, 404, shopper);
    assert.deepEqual((await api('GET', '/gifts/reservations', 200, shopper)).gifts, []);
    await api('PATCH', giftPath + '/purchase', 403, { token: shopper.token, body: { purchased: false } });
    assert.equal((await api('PATCH', giftPath + '/reserve', 200, otherShopper)).purchased, false);
    console.log('Passed: login, generated gift IDs, sharing, private reservations and purchases, and access revocation.');
} finally {
    try {
        if (listId != null) await api('DELETE', '/lists/' + listId, 200, accounts[0]);
    } finally {
        try {
            const results = await Promise.allSettled(accounts.map(account => api('DELETE', '/users/me', 200, account)));
            if (results.some(result => result.status === 'rejected')) {
                throw new Error('A test account could not be cleaned up. Look for accounts ending in ' + suffix + ' in HintDrop Dev.');
            }
        } finally {
            if (child.pid && child.exitCode === null && child.signalCode === null) {
                const exited = once(child, 'exit');
                child.kill('SIGTERM');
                await exited;
            }
        }
    }
}
