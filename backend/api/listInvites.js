import { createHash, randomBytes } from 'node:crypto';
import { DataTypes, Op, QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';
import { checkListOpen } from './adultLists.js';
import { sharingBlocked } from './sharingSafety.js';
import { List, UserList, sequelize } from '../models.js';

export const ListInvite = sequelize.define('ListInvite', {
	id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
	list_id: {
		type: DataTypes.INTEGER,
		allowNull: false,
		references: { model: List, key: 'id' },
		onDelete: 'CASCADE',
	},
	token_hash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
	expires_at: { type: DataTypes.DATE, allowNull: false },
	used_at: { type: DataTypes.DATE, allowNull: true },
}, {
	tableName: 'list_invites',
	timestamps: true,
	underscored: true,
	indexes: [{ name: 'list_invites_list_id_idx', fields: ['list_id'] }],
});

const week = 7 * 24 * 60 * 60 * 1000;
const maxOpenInvites = 20;
const hashToken = token => createHash('sha256').update(token).digest('hex');
const activeInvites = () => ({ used_at: null, expires_at: { [Op.gt]: new Date() } });
const formatInvite = invite => ({ id: invite.id, expiresAt: invite.expires_at });
const noLongerValid = () => new ApiError(404, 'This invite is invalid, expired, or already used.');

const readId = value => {
	if (!/^\d+$/.test(value ?? '') || Number(value) < 1 || Number(value) > 2147483647) {
		throw new ApiError(400, 'Invalid list or invite ID');
	}
	return Number(value);
};

const requireOwner = async (userId, listId, transaction) => {
	const membership = await UserList.findOne({
		where: { list_id: listId, user_id: userId, role: 'owner', archived_at: null },
		attributes: ['id'],
		transaction,
	});
	if (!membership) throw new ApiError(404, 'List not found or access denied');
};

export const getListInvites = async (req, res) => {
	res.set('Cache-Control', 'private, no-store');
	const listId = readId(req.params.listId);
	await requireOwner(req.user.id, listId);
	const invites = await ListInvite.findAll({
		where: { list_id: listId, ...activeInvites() },
		attributes: ['id', 'expires_at'],
		order: [['created_at', 'DESC'], ['id', 'DESC']],
	});
	return { status: 200, content: { invites: invites.map(formatInvite) } };
};

export const createListInvite = async (req, res) => {
	res.set('Cache-Control', 'private, no-store');
	const listId = readId(req.params.listId);
	return sequelize.transaction(async transaction => {
		await requireOwner(req.user.id, listId, transaction);
		// Lock the list so simultaneous requests can't exceed the open link limit.
		const list = await List.findByPk(listId, { attributes: ['id', 'is_shareable', 'closed_at'], transaction, lock: true });
		if (!list) throw new ApiError(404, 'List not found or access denied');
		checkListOpen(list);
		if (!list.is_shareable) throw new ApiError(403, 'Turn on sharing for this list first.');

		const count = await ListInvite.count({ where: { list_id: listId, ...activeInvites() }, transaction });
		if (count >= maxOpenInvites) throw new ApiError(409, 'Revoke an unused invite before creating another.');

		const token = randomBytes(32).toString('base64url');
		const invite = await ListInvite.create({
			list_id: listId,
			token_hash: hashToken(token),
			expires_at: new Date(Date.now() + week),
		}, { transaction });
		return { status: 201, content: { invite: formatInvite(invite), token } };
	});
};

export const revokeListInvite = async (req, res) => {
	res.set('Cache-Control', 'private, no-store');
	const listId = readId(req.params.listId);
	const inviteId = readId(req.params.inviteId);
	await requireOwner(req.user.id, listId);

	const removed = await ListInvite.destroy({ where: { id: inviteId, list_id: listId, ...activeInvites() } });
	if (!removed) throw new ApiError(404, 'This invite is no longer active.');
	return { status: 200 };
};

export const acceptListInvite = async (req, res) => {
	res.set('Cache-Control', 'private, no-store');
	const token = req.body?.token;
	if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(token)) throw noLongerValid();

	const token_hash = hashToken(token);
	return sequelize.transaction(async transaction => {
		const candidate = await ListInvite.findOne({ where: { token_hash }, attributes: ['list_id'], transaction });
		if (!candidate) throw noLongerValid();
		const owner = await UserList.findOne({
			where: { list_id: candidate.list_id, role: 'owner', archived_at: null },
			attributes: ['user_id'], transaction,
		});
		if (!owner || await sharingBlocked(req.user.id, owner.user_id, transaction)) throw noLongerValid();

		// Lock the list before the invite, in the same order used by list deletion.
		const list = await List.findByPk(candidate.list_id, {
			attributes: ['id', 'is_shareable', 'closed_at'], transaction, lock: transaction.LOCK.SHARE,
		});
		if (!list?.is_shareable || list.closed_at) throw noLongerValid();

		const invite = await ListInvite.findOne({ where: { token_hash }, transaction, lock: true });
		const now = new Date();
		if (!invite || invite.used_at || invite.expires_at <= now) throw noLongerValid();

		// The unique membership key protects against simultaneous link accepts and username shares.
		// Leave active memberships unchanged. An old, revoked membership comes back as a viewer only.
		const added = await sequelize.query(`
			INSERT INTO public.userlists (user_id, list_id, role, created_at, updated_at)
			VALUES ($1, $2, 'viewer', NOW(), NOW())
			ON CONFLICT (user_id, list_id) DO UPDATE SET
				role = 'viewer', archived_at = NULL, last_opened_at = NULL, pinned_at = NULL, adult_ack_version = NULL, updated_at = NOW()
			WHERE userlists.archived_at IS NOT NULL AND userlists.role <> 'owner'
			RETURNING id
		`, { bind: [req.user.id, list.id], type: QueryTypes.SELECT, transaction });
		if (added.length === 0) throw new ApiError(409, 'You already have access to this list.');
		await invite.update({ used_at: now }, { transaction });
		await sequelize.query(`
			update public.list_share_requests set status = 'accepted', resolved_at = now()
			where list_id = $1 and sender_id = $2 and recipient_id = $3 and status = 'pending'
		`, { bind: [list.id, owner.user_id, req.user.id], transaction });

		return { status: 200, content: { listId: list.id } };
	});
};
