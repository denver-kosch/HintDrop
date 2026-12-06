import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';
import { sequelize } from '../models.js';
import { checkAdultList } from './adultLists.js';

const readId = value => {
    if (!/^\d+$/.test(String(value)) || Number(value) < 1 || Number(value) > 2147483647) {
        throw new ApiError(400, 'Invalid ID.');
    }
    return Number(value);
};
const noAccess = () => new ApiError(404, 'Shared list not found or access denied.');
const privateResponse = res => res.set('Cache-Control', 'private, no-store');

// A block and a share for the same pair must not race, including through an invite.
export async function lockSharingPair(first, second, transaction, db = sequelize) {
    const low = Math.min(first, second);
    const high = Math.max(first, second);
    await db.query('select pg_advisory_xact_lock($1::integer, $2::integer)', {
        bind: [low, high], type: QueryTypes.SELECT, transaction,
    });
}

export async function sharingBlocked(first, second, transaction, db = sequelize) {
    await lockSharingPair(first, second, transaction, db);
    const [block] = await db.query(`
        select 1 from public.user_blocks
        where (blocker_id = $1 and blocked_id = $2) or (blocker_id = $2 and blocked_id = $1)
        limit 1
    `, { bind: [first, second], type: QueryTypes.SELECT, transaction });
    return Boolean(block);
}

export async function excludeBlockedUsers(userId, db = sequelize) {
    const rows = await db.query(`
        select blocked_id as id from public.user_blocks where blocker_id = $1
        union
        select blocker_id as id from public.user_blocks where blocked_id = $1
    `, { bind: [userId], type: QueryTypes.SELECT });
    return rows.map(row => row.id);
}

async function releaseReservations(db, transaction, userId, listId) {
    await db.query(`
        update public.gifts set reserved_by_user_id = null, purchased = false
        where list_id = $1 and reserved_by_user_id = $2
    `, { bind: [listId, userId], transaction });
}

export const leaveList = async (req, res, db = sequelize) => {
    privateResponse(res);
    const listId = readId(req.params.listId);
    const userId = req.user.id;
    return db.transaction(async transaction => {
        const [membership] = await db.query(`
            update public.userlists
            set archived_at = now(), adult_ack_version = null, pinned_at = null, last_opened_at = null, updated_at = now()
            where user_id = $1 and list_id = $2 and role in ('viewer', 'editor') and archived_at is null
            returning id
        `, { bind: [userId, listId], type: QueryTypes.SELECT, transaction });
        if (!membership) throw noAccess();
        await releaseReservations(db, transaction, userId, listId);
        return { status: 200 };
    });
};

export const listBlockedUsers = async (req, res, db = sequelize) => {
    privateResponse(res);
    const users = await db.query(`
        select u.id, u.username from public.user_blocks b join public.users u on u.id = b.blocked_id
        where b.blocker_id = $1 order by lower(u.username), u.id
    `, { bind: [req.user.id], type: QueryTypes.SELECT });
    return { status: 200, content: { users } };
};

async function ownerFromSharedList(db, transaction, userId, listId, lock = false) {
    const [row] = await db.query(`
        select owner.user_id, l.adult_by_owner, l.adult_by_staff, l.adult_version,
               member.role, member.adult_ack_version
        from public.lists l
        join public.userlists member on member.list_id = l.id and member.user_id = $1
            and member.role in ('viewer', 'editor') and member.archived_at is null
        join public.userlists owner on owner.list_id = l.id and owner.role = 'owner' and owner.archived_at is null
        where l.id = $2 and l.closed_at is null
        ${lock ? 'for share of l, member, owner' : ''}
    `, { bind: [userId, listId], type: QueryTypes.SELECT, transaction });
    if (!row) throw noAccess();
    checkAdultList(row, row);
    return row.user_id;
}

export const blockUser = async (req, res, db = sequelize) => {
    privateResponse(res);
    const { username, listId: rawListId } = req.body ?? {};
    const fromList = rawListId !== undefined;
    const listId = fromList ? readId(rawListId) : null;
    const name = typeof username === 'string' ? username.trim().replace(/^@/, '') : '';
    if (fromList ? username !== undefined : !name || name.length > 255 || name.includes('\0')) {
        throw new ApiError(400, 'Enter a username or choose a shared list.');
    }
    const userId = req.user.id;
    return db.transaction(async transaction => {
        const targetId = fromList ? await ownerFromSharedList(db, transaction, userId, listId)
            : (await db.query(`
                select id from public.users where lower(username) = lower($1)
                order by (username = $1) desc, id limit 1
            `, { bind: [name], type: QueryTypes.SELECT, transaction }))[0]?.id;
        if (!targetId) throw new ApiError(404, 'Account not found.');
        if (targetId === userId) throw new ApiError(400, 'You cannot block your own account.');
        await lockSharingPair(userId, targetId, transaction, db);
        // Keep user locks ahead of list locks, like the account deletion transaction.
        const users = await db.query(`
            select id from public.users where id in ($1, $2) order by id for key share
        `, { bind: [userId, targetId], type: QueryTypes.SELECT, transaction });
        if (users.length !== 2) throw new ApiError(404, 'Account not found.');
        if (fromList && await ownerFromSharedList(db, transaction, userId, listId, true) !== targetId) throw noAccess();

        await applyBlock(db, transaction, userId, targetId);
        return { status: 200 };
    });
};

export async function applyBlock(db, transaction, userId, targetId) {
    await db.query(`
        insert into public.user_blocks (blocker_id, blocked_id)
        values ($1, $2) on conflict do nothing
    `, { bind: [userId, targetId], transaction });
    const removed = await db.query(`
        update public.userlists member
        set archived_at = now(), adult_ack_version = null, pinned_at = null, last_opened_at = null, updated_at = now()
        from public.userlists owner
        where member.list_id = owner.list_id and owner.role = 'owner' and owner.archived_at is null
          and member.role in ('viewer', 'editor') and member.archived_at is null
          and ((owner.user_id = $1 and member.user_id = $2) or (owner.user_id = $2 and member.user_id = $1))
        returning member.list_id, member.user_id
    `, { bind: [userId, targetId], type: QueryTypes.SELECT, transaction });
    for (const membership of removed) {
        await releaseReservations(db, transaction, membership.user_id, membership.list_id);
    }
    await db.query(`
        update public.list_share_requests set status = 'closed', resolved_at = now()
        where status = 'pending' and
            ((sender_id = $1 and recipient_id = $2) or (sender_id = $2 and recipient_id = $1))
    `, { bind: [userId, targetId], transaction });
}

export const unblockUser = async (req, res, db = sequelize) => {
    privateResponse(res);
    const userId = req.user.id;
    const targetId = readId(req.params.userId);
    return db.transaction(async transaction => {
        await lockSharingPair(userId, targetId, transaction, db);
        await db.query('delete from public.user_blocks where blocker_id = $1 and blocked_id = $2', {
            bind: [userId, targetId], transaction,
        });
        return { status: 200 };
    });
};
