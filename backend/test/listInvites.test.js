import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { Op } from 'sequelize';
import { List, UserList, sequelize } from '../models.js';
import { ListInvite, acceptListInvite, createListInvite, getListInvites, revokeListInvite } from '../api/listInvites.js';

const req = (userId, params = {}, body = {}) => ({ user: { id: userId }, params, body });
const res = { set(name, value) { assert.equal(name, 'Cache-Control'); assert.equal(value, 'private, no-store'); } };

test('owners alone can generate, list and revoke private invitation links', async t => {
	const transaction = {};
	const saved = [];
	t.mock.method(sequelize, 'transaction', async work => work(transaction));
	t.mock.method(UserList, 'findOne', async ({ where }) => (
		where.user_id === 1 && where.list_id === 10 && where.role === 'owner' ? { id: 20 } : null
	));
	t.mock.method(List, 'findByPk', async id => ({ id, is_shareable: true }));
	t.mock.method(ListInvite, 'count', async () => 0);
	t.mock.method(ListInvite, 'create', async input => {
		const row = { ...input, id: 99 };
		saved.push(row);
		return row;
	});
	t.mock.method(ListInvite, 'findAll', async ({ where, attributes }) => {
		assert.equal(where.list_id, 10);
		assert(where.expires_at[Op.gt] instanceof Date);
		assert.equal(where.used_at, null);
		assert.deepEqual(attributes, ['id', 'expires_at']);
		return saved;
	});
	t.mock.method(ListInvite, 'destroy', async ({ where }) => {
		assert.equal(where.used_at, null);
		const index = saved.findIndex(row => row.id === where.id && row.list_id === where.list_id);
		if (index < 0) return 0;
		saved.splice(index, 1);
		return 1;
	});

	const list = { listId: '10' };
	await assert.rejects(createListInvite(req(2, list), res), { status: 404 });
	await assert.rejects(getListInvites(req(2, list), res), { status: 404 });
	await assert.rejects(revokeListInvite(req(2, { ...list, inviteId: '99' }), res), { status: 404 });
	const created = await createListInvite(req(1, list), res);
	assert.equal(created.status, 201);
	const { token, invite } = created.content;
	assert.match(token, /^[A-Za-z0-9_-]{43}$/);
	assert.equal(invite.id, 99);
	assert(invite.expiresAt.getTime() > Date.now());
	assert.equal(saved[0].token_hash, createHash('sha256').update(token).digest('hex'));
	assert(!JSON.stringify(saved).includes(token));
	assert.deepEqual((await getListInvites(req(1, list), res)).content, { invites: [invite] });
	await revokeListInvite(req(1, { ...list, inviteId: '99' }), res);
	assert.deepEqual(saved, []);
});

test('accepting an invite locks the list and invite, grants viewer only, and consumes the link once', async t => {
	const transaction = { LOCK: { SHARE: 'SHARE' } };
	const token = 'a'.repeat(43);
	const unknownToken = 'b'.repeat(43);
	const expectedHash = createHash('sha256').update(token).digest('hex');
	let linked = false;
	let listShareable = true;
	const invite = {
		list_id: 10,
		expires_at: new Date(Date.now() + 60000),
		used_at: null,
		async update(value, options) {
			assert.equal(options.transaction, transaction);
			this.used_at = value.used_at;
		},
	};
	t.mock.method(sequelize, 'transaction', async work => work(transaction));
	t.mock.method(List, 'findByPk', async (id, options) => {
		assert.equal(options.lock, 'SHARE');
		assert.equal(options.transaction, transaction);
		return { id, is_shareable: listShareable };
	});
	t.mock.method(ListInvite, 'findOne', async ({ where, attributes, lock }) => {
		if (where.token_hash !== expectedHash) return null;
		if (!attributes) assert.equal(lock, true);
		return invite;
	});
	t.mock.method(UserList, 'findOne', async () => ({ user_id: 1 }));
	t.mock.method(sequelize, 'query', async (sql, options) => {
		assert.equal(options.transaction, transaction);
		if (sql.includes('pg_advisory_xact_lock') || sql.includes('from public.user_blocks')) {
			assert.deepEqual(options.bind, sql.includes('pg_advisory_xact_lock') ? [1, 2] : [2, 1]);
			return [];
		}
		if (sql.includes('update public.list_share_requests')) {
			assert.deepEqual(options.bind, [10, 1, 2]);
			return [];
		}
		assert.match(sql, /VALUES \(\$1, \$2, 'viewer'/);
		assert.match(sql, /ON CONFLICT \(user_id, list_id\)/);
		assert.match(sql, /archived_at IS NOT NULL/);
		assert.equal(options.transaction, transaction);
		assert.deepEqual(options.bind, [2, 10]);
		return linked ? [] : [{ id: 50 }];
	});

	await assert.rejects(acceptListInvite(req(2, {}, { token: 'invalid' }), res), { status: 404 });
	await assert.rejects(acceptListInvite(req(2, {}, { token: unknownToken }), res), { status: 404 });
	listShareable = false;
	await assert.rejects(acceptListInvite(req(2, {}, { token }), res), { status: 404 });
	listShareable = true;
	const expiresAt = invite.expires_at;
	invite.expires_at = new Date(0);
	await assert.rejects(acceptListInvite(req(2, {}, { token }), res), { status: 404 });
	invite.expires_at = expiresAt;

	linked = true;
	await assert.rejects(acceptListInvite(req(2, {}, { token }), res), { status: 409 });
	assert.equal(invite.used_at, null);
	linked = false;
	assert.deepEqual((await acceptListInvite(req(2, {}, { token }), res)).content, { listId: 10 });
	assert(invite.used_at instanceof Date);
	await assert.rejects(acceptListInvite(req(2, {}, { token }), res), { status: 404 });
});
