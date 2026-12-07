import { QueryTypes } from 'sequelize';
import { ApiError, profilePhotoFor } from '../functions.js';
import { nameInitials } from '../profileNames.js';
import { List, User, UserList, sequelize } from '../models.js';
import { sharingBlocked, applyBlock } from './sharingSafety.js';

const select = (db, sql, bind, transaction) => db.query(sql, { bind, transaction, type: QueryTypes.SELECT });
const privateResponse = res => res.set('Cache-Control', 'private, no-store');
const unavailable = () => new ApiError(404, 'This request is no longer available.');
const validId = value => /^\d+$/.test(String(value)) && Number(value) > 0 && Number(value) <= 2147483647;

async function openList(transaction, listId, sender) {
    const list = await List.findByPk(listId, { transaction, lock: transaction.LOCK.SHARE });
    if (!list?.is_shareable || list.closed_at) return null;
    const owner = await UserList.findOne({
        where: { user_id: sender, list_id: listId, role: 'owner', archived_at: null }, transaction,
    });
    return owner ? list : null;
}

export const sendListRequest = async (req, res) => {
    privateResponse(res);
    const { username, role = 'viewer' } = req.body ?? {};
    const listId = Number(req.params.listId);
    const sender = req.user.id;
    if (!validId(req.params.listId) || typeof username !== 'string' || !username.trim() || username.length > 255
        || !['viewer', 'editor'].includes(role)) throw new ApiError(400, 'Choose a valid list and recipient.');

    const target = await User.findOne({ where: { username: username.trim() }, attributes: ['id'] });
    if (!target) throw new ApiError(404, 'User not found.');
    if (target.id === sender) throw new ApiError(400, 'You cannot share a list with yourself.');

    return sequelize.transaction(async transaction => {
        if (await sharingBlocked(sender, target.id, transaction)) throw new ApiError(404, 'User not found.');
        // One sender-wide lock also makes the daily limit hold across different recipients.
        await select(sequelize, 'select pg_advisory_xact_lock($1::bigint)', [-sender], transaction);
        const [recipient] = await select(sequelize, 'select list_requests_enabled from public.users where id = $1 for share',
            [target.id], transaction);
        if (!recipient?.list_requests_enabled) throw new ApiError(403, 'This user is not receiving list requests.');

        const list = await openList(transaction, listId, sender);
        if (!list) throw new ApiError(403, 'You cannot share this list.');
        const [member] = await select(sequelize, 'select id from public.userlists where user_id = $1 and list_id = $2 and archived_at is null',
            [target.id, listId], transaction);
        if (member) throw new ApiError(409, 'This user already has access to this list.');

        await sequelize.query(`
            update public.list_share_requests set status = 'closed', resolved_at = now()
            where sender_id = $1 and recipient_id = $2 and status = 'pending' and created_at <= now() - interval '7 days'
        `, { bind: [sender, target.id], transaction });
        const [recent] = await select(sequelize, `
            select status from public.list_share_requests where sender_id = $1 and recipient_id = $2
              and (status = 'pending' or (status = 'declined' and resolved_at > now() - interval '48 hours'))
            order by (status = 'pending') desc limit 1
        `, [sender, target.id], transaction);
        if (recent) throw new ApiError(409, recent.status === 'pending'
            ? 'You already have a pending list request for this person.'
            : 'Wait before sending another request to this person.');

        const [{ count }] = await select(sequelize, `
            select count(*)::integer as count from public.list_share_requests
            where sender_id = $1 and created_at > now() - interval '1 day'
        `, [sender], transaction);
        if (count >= 20) throw new ApiError(429, 'You have reached the daily list request limit.');

        await sequelize.query(`
            insert into public.list_share_requests (list_id, sender_id, recipient_id, role) values ($1, $2, $3, $4)
        `, { bind: [listId, sender, target.id, role], transaction });
        return { status: 202, content: { requested: true } };
    });
};

export const getListRequests = async (req, res) => {
    privateResponse(res);
    const userId = req.user.id;
    const [settings, requests] = await Promise.all([
        select(sequelize, 'select list_requests_enabled as enabled from public.users where id = $1', [userId]),
        select(sequelize, `
            select r.id, u.id as sender_id, u.username, u.has_pfp, u.pfp_version, u.first_name, u.last_name, case when l.adult_by_owner or l.adult_by_staff then null else l.name end as name,
                   l.adult_by_owner or l.adult_by_staff as adult
            from public.list_share_requests r
            join public.users u on u.id = r.sender_id
            join public.lists l on l.id = r.list_id and l.is_shareable and l.closed_at is null
            join public.userlists owner on owner.list_id = l.id and owner.user_id = r.sender_id
                and owner.role = 'owner' and owner.archived_at is null
            where r.recipient_id = $1 and r.status = 'pending' and r.created_at > now() - interval '7 days'
              and not exists (select 1 from public.userlists m where m.user_id = $1 and m.list_id = r.list_id and m.archived_at is null)
              and not exists (select 1 from public.user_blocks b where
                (b.blocker_id = $1 and b.blocked_id = r.sender_id) or (b.blocked_id = $1 and b.blocker_id = r.sender_id))
            order by r.id desc limit 50
        `, [userId]),
    ]);
    return { status: 200, content: {
        enabled: settings[0]?.enabled === true,
        requests: requests.map(({ sender_id, has_pfp, pfp_version, first_name, last_name, ...request }) => ({
            ...request, initials: nameInitials({ first_name, last_name }), profilePic: profilePhotoFor({ id: sender_id, has_pfp, pfp_version }),
        })),
    } };
};

export const setListRequestsEnabled = async (req, res) => {
    privateResponse(res);
    const { enabled } = req.body ?? {};
    if (typeof enabled !== 'boolean') throw new ApiError(400, 'Choose whether to receive list requests.');
    await sequelize.query('update public.users set list_requests_enabled = $1 where id = $2', { bind: [enabled, req.user.id] });
    return { status: 200, content: { enabled } };
};

export const respondToListRequest = async (req, res) => {
    privateResponse(res);
    const userId = req.user.id;
    const { decision, reason, details } = req.body ?? {};
    if (!validId(req.params.id) || !['accept', 'decline', 'block', 'report'].includes(decision)) throw unavailable();
    const requestId = Number(req.params.id);
    const note = typeof details === 'string' ? details.trim() || null : null;
    if (decision === 'report' && (!['spam', 'harassment', 'other'].includes(reason)
        || (details != null && typeof details !== 'string') || note?.includes('\0')
        || note?.length > 500 || (reason === 'other' && !note))) {
        throw new ApiError(400, 'Choose a reason and keep details to 500 characters or fewer.');
    }

    return sequelize.transaction(async transaction => {
        const [candidate] = await select(sequelize, 'select sender_id, list_id from public.list_share_requests where id = $1 and recipient_id = $2',
            [requestId, userId], transaction);
        if (!candidate || await sharingBlocked(userId, candidate.sender_id, transaction)) throw unavailable();

        const users = await select(sequelize, 'select id from public.users where id in ($1, $2) order by id for key share',
            [userId, candidate.sender_id], transaction);
        if (users.length !== 2) throw unavailable();
        const list = decision === 'accept'
            ? await openList(transaction, candidate.list_id, candidate.sender_id)
            : await List.findByPk(candidate.list_id, { transaction, lock: transaction.LOCK.SHARE });
        if (!list) throw unavailable();

        const [request] = await select(sequelize, `
            select sender_id, list_id, role from public.list_share_requests
            where id = $1 and recipient_id = $2 and status = 'pending'
              and created_at > now() - interval '7 days' for update
        `, [requestId, userId], transaction);
        if (!request) throw unavailable();

        if (decision === 'block') {
            await applyBlock(sequelize, transaction, userId, request.sender_id);
            return { status: 200 };
        }
        if (decision === 'report') {
            await sequelize.query(`
                insert into public.user_reports (reporter_id, reported_id, source_list_id, reason, details)
                values ($1, $2, $3, $4, $5)
                on conflict (reporter_id, reported_id) where reviewed_at is null do nothing
            `, { bind: [userId, request.sender_id, request.list_id, reason, note], transaction });
        }
        if (decision === 'accept') {
            await sequelize.query(`
                insert into public.userlists (user_id, list_id, role, created_at, updated_at)
                values ($1, $2, $3, now(), now()) on conflict (user_id, list_id) do update set
                    role = excluded.role, archived_at = null, pinned_at = null, last_opened_at = null,
                    adult_ack_version = null, updated_at = now()
                where userlists.archived_at is not null and userlists.role <> 'owner'
            `, { bind: [userId, request.list_id, request.role], transaction });
        }
        await sequelize.query('update public.list_share_requests set status = $1, resolved_at = now() where id = $2',
            { bind: [decision === 'accept' ? 'accepted' : 'declined', requestId], transaction });
        return { status: 200, content: decision === 'accept' ? { listId: request.list_id } : {} };
    });
};
