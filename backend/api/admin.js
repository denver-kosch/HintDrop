import { QueryTypes } from 'sequelize';
import { ApiError, asyncHandler } from '../functions.js';
import { sequelize } from '../models.js';
import { getSupabaseUser } from './supabaseAuth.js';
import { SUPABASE_AUTH_URL } from '../config.js';
import { mountDeletionReviews } from './adminReviews.js';
import { cleanDeletedPhotos } from '../deletedPhotos.js';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const readTargetId = value => {
    if (!/^\d+$/.test(value ?? '') || Number(value) < 1 || Number(value) > 2147483647) {
        throw new ApiError(400, 'Invalid account ID');
    }
    return Number(value);
};

const authDelete = secret => async id => {
    const response = await fetch(SUPABASE_AUTH_URL + '/auth/v1/admin/users/' + id, {
        method: 'DELETE',
        headers: { apikey: secret, 'Content-Type': 'application/json' },
        body: JSON.stringify({ should_soft_delete: false }),
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
    });
    if (!response.ok) throw new Error('Auth rejected account deletion');
};

export function mountAdminRoutes(app, {
    superadminId, deleteKey, verifyUser = getSupabaseUser, db = sequelize,
    deleteAuthUser = deleteKey?.startsWith('sb_secret_') ? authDelete(deleteKey) : undefined,
    cleanupPhotos = cleanDeletedPhotos,
} = {}) {
    if (!uuid.test(superadminId ?? '')) return;
    const rootId = superadminId.toLowerCase();

    const authorized = (handler, ownerOnly = false) => asyncHandler(async (req, res) => {
        res.set('Cache-Control', 'private, no-store');
        const login = await verifyUser(req);
        const [actor] = await db.query(`
            select u.id, case when u.auth_user_id = $2::uuid then 'superadmin'
                              when a.user_id is not null then 'admin' else 'user' end as role
            from public.users u
            left join public.admin_grants a on a.user_id = u.id
            where u.auth_user_id = $1::uuid and u.suspended_at is null
        `, { bind: [login.id, rootId], type: QueryTypes.SELECT });
        if (!actor || actor.role === 'user' || (ownerOnly && actor.role !== 'superadmin')) {
            throw new ApiError(403, 'You do not have permission to use this admin tool.');
        }
        return handler(req, actor);
    });

    mountDeletionReviews(app, { authorized, db, rootId, readTargetId });

    app.get('/admin/api/me', authorized((_req, actor) => ({ status: 200, content: { role: actor.role, canDelete: actor.role === 'superadmin' && Boolean(deleteAuthUser) } })));

    app.get('/admin/api/accounts', authorized(async (req, actor) => {
        const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
        const filter = req.query.role ?? 'all';
        const rawPage = req.query.page ?? '1';
        if (query.length === 1 || query.length > 120) throw new ApiError(400, 'Enter 2 to 120 characters.');
        if (!['all', 'staff', 'user', 'suspended'].includes(filter)) throw new ApiError(400, 'Invalid account filter.');
        if (typeof rawPage !== 'string' || !/^[1-9]\d{0,3}$/.test(rawPage)) throw new ApiError(400, 'Invalid page.');
        const page = Number(rawPage);
        const pageSize = 20;
        // Treat wildcard characters as normal search text.
        const pattern = query.replace(/[\\%_]/g, '\\$&') + '%';
        const accounts = await db.query(`
            with directory as (
                select u.id, u.username, u.created_at, u.suspended_at,
                       case when $3::boolean then u.email else null end as email,
                       case when u.auth_user_id = $2::uuid then 'superadmin'
                            when a.user_id is not null then 'admin' else 'user' end as role
                from public.users u
                left join public.admin_grants a on a.user_id = u.id
                where u.auth_user_id is not null
                  and (lower(u.username) like $1 or ($3::boolean and lower(u.email) like $1))
            )
            select id, username, email, role, created_at, suspended_at
            from directory
            where $4 = 'all' or ($4 = 'staff' and role in ('admin', 'superadmin')) or role = $4 or ($4 = 'suspended' and suspended_at is not null)
            order by case when $1 <> '%' then username end, created_at desc, id desc
            limit $5 offset $6
        `, { bind: [pattern, rootId, actor.role === 'superadmin', filter, pageSize + 1, (page - 1) * pageSize], type: QueryTypes.SELECT });
        return { status: 200, content: { accounts: accounts.slice(0, pageSize), hasNext: accounts.length > pageSize && page < 9999 } };
    }));

    app.get('/admin/api/activity', authorized(async () => {
        const events = await db.query(`
            select a.id::text, a.created_at, a.action, a.actor_user_id, a.target_user_id,
                   actor.username as actor_username, target.username as target_username
            from public.admin_audit a
            left join public.users actor on actor.id = a.actor_user_id
            left join public.users target on target.id = a.target_user_id
            order by a.id desc limit 25
        `, { type: QueryTypes.SELECT });
        return { status: 200, content: { events } };
    }, true));

    app.patch('/admin/api/accounts/:id/role', authorized(async (req, actor) => {
        const id = readTargetId(req.params.id);
        const role = req.body?.role;
        if (!['user', 'admin'].includes(role)) throw new ApiError(400, 'Choose User or Admin.');
        return db.transaction(async transaction => {
            const [target] = await db.query(
                'select auth_user_id, suspended_at from public.users where id = $1 for update',
                { bind: [id], type: QueryTypes.SELECT, transaction },
            );
            if (!target?.auth_user_id) throw new ApiError(404, 'No linked account found.');
            if (target.auth_user_id === rootId) throw new ApiError(409, 'The superadmin role cannot be changed here.');
            if (role === 'admin' && target.suspended_at) throw new ApiError(409, 'Restore this account before giving it admin access.');
            const [changed] = await db.query(role === 'admin'
                ? 'insert into public.admin_grants (user_id) values ($1) on conflict do nothing returning user_id'
                : 'delete from public.admin_grants where user_id = $1 returning user_id',
            { bind: [id], type: QueryTypes.SELECT, transaction });
            if (changed) {
                await db.query('insert into public.admin_audit (actor_user_id, target_user_id, action) values ($1, $2, $3)',
                    { bind: [actor.id, id, role === 'admin' ? 'grant_admin' : 'revoke_admin'], transaction });
            }
            return { status: 200, content: { role } };
        });
    }, true));

    app.patch('/admin/api/accounts/:id/suspension', authorized(async (req, actor) => {
        const id = readTargetId(req.params.id);
        const suspended = req.body?.suspended;
        if (typeof suspended !== 'boolean') throw new ApiError(400, 'Choose Suspend or Restore.');
        if (!suspended && actor.role !== 'superadmin') throw new ApiError(403, 'Only the superadmin can restore access.');

        return db.transaction(async transaction => {
            // The role-change handler takes the same lock before granting admin access.
            const [target] = await db.query(`
                select auth_user_id, suspended_at from public.users where id = $1 for update
            `, { bind: [id], type: QueryTypes.SELECT, transaction });
            if (!target?.auth_user_id) throw new ApiError(404, 'No linked account found.');
            if (target.auth_user_id === rootId) throw new ApiError(409, 'The superadmin account is protected.');
            const [admin] = await db.query('select user_id from public.admin_grants where user_id = $1',
                { bind: [id], type: QueryTypes.SELECT, transaction });
            if (admin && actor.role !== 'superadmin') throw new ApiError(403, 'Only the superadmin can suspend an admin.');
            let adminRemoved = false;
            if (admin && (suspended || target.suspended_at)) {
                await db.query('delete from public.admin_grants where user_id = $1',
                    { bind: [id], transaction });
                await db.query('insert into public.admin_audit (actor_user_id, target_user_id, action) values ($1, $2, $3)',
                    { bind: [actor.id, id, 'revoke_admin'], transaction });
                adminRemoved = true;
            }

            let suspendedAt = target.suspended_at;
            if (Boolean(suspendedAt) !== suspended) {
                const [updated] = await db.query(`
                    update public.users set suspended_at = case when $2::boolean then now() else null end
                    where id = $1 returning suspended_at
                `, { bind: [id, suspended], type: QueryTypes.SELECT, transaction });
                suspendedAt = updated.suspended_at;
                await db.query('insert into public.admin_audit (actor_user_id, target_user_id, action) values ($1, $2, $3)',
                    { bind: [actor.id, id, suspended ? 'suspend_account' : 'restore_account'], transaction });
            }
            const role = admin && !adminRemoved ? 'admin' : 'user';
            return { status: 200, content: { suspended_at: suspendedAt, role, adminRemoved } };
        });
    }));

    app.get('/admin/api/accounts/:id/deletion-preview', authorized(async req => {
        const id = readTargetId(req.params.id);
        const [impact] = await db.query(`
            with owned as (
                select list_id from public.userlists where user_id = $1 and role = 'owner'
            )
            select u.username, u.auth_user_id = $2::uuid as protected,
                   (select count(*) from owned)::integer as "ownedLists",
                   (select count(*) from owned o where exists (
                       select 1 from public.userlists m
                       where m.list_id = o.list_id and m.user_id <> u.id and m.archived_at is null
                   ))::integer as "sharedLists",
                   (select count(*) from public.userlists m
                    where m.user_id = u.id and m.archived_at is null and m.role <> 'owner')::integer as memberships,
                   (select count(*) from public.gifts g where g.reserved_by_user_id = u.id)::integer as reservations
            from public.users u where u.id = $1 and u.auth_user_id is not null
        `, { bind: [id, rootId], type: QueryTypes.SELECT });
        if (!impact) throw new ApiError(404, 'No linked account found.');
        if (impact.protected) throw new ApiError(409, 'The superadmin account is protected.');
        const { username, ownedLists, sharedLists, memberships, reservations } = impact;
        return { status: 200, content: { impact: { username, ownedLists, sharedLists, memberships, reservations } } };
    }, true));

    app.delete('/admin/api/accounts/:id', authorized(async (req, actor) => {
        if (!deleteAuthUser) throw new ApiError(503, 'Account deletion is not configured on this server.');
        const id = readTargetId(req.params.id);
        const confirm = req.body?.username;
        const reviewId = req.body?.reviewId != null ? readTargetId(String(req.body.reviewId)) : null;
        const authId = await db.transaction(async transaction => {
            const [target] = await db.query(
                'select auth_user_id, username from public.users where id = $1 for update',
                { bind: [id], type: QueryTypes.SELECT, transaction },
            );
            if (!target?.auth_user_id) throw new ApiError(404, 'No linked account found.');
            if (target.auth_user_id === rootId) throw new ApiError(409, 'The superadmin account is protected.');
            if (confirm !== target.username) throw new ApiError(400, 'Type the exact username to confirm.');
            const [staff] = await db.query('select user_id from public.admin_grants where user_id = $1',
                { bind: [id], type: QueryTypes.SELECT, transaction });
            if (staff) throw new ApiError(409, 'Remove admin access before deleting this account.');
            if (reviewId) {
                const [pending] = await db.query('select id from public.admin_deletion_reviews where id = $1 and target_user_id = $2',
                    { bind: [reviewId, id], type: QueryTypes.SELECT, transaction });
                if (!pending) throw new ApiError(409, 'That request is no longer pending for this account.');
            }

            await db.query(`
                insert into public.account_deletion_requests (target_user_id, actor_user_id, confirmed_username, expires_at)
                values ($1, $2, $3, now() + interval '10 minutes')
                on conflict (target_user_id) do update set actor_user_id = excluded.actor_user_id,
                    confirmed_username = excluded.confirmed_username, expires_at = excluded.expires_at
            `, { bind: [id, actor.id, confirm], transaction });
            return target.auth_user_id;
        });
        try {
            await deleteAuthUser(authId);
        } catch {
            // A lost Auth response can still have committed. Trust the database audit.
        }
        const [completed] = await db.query(
            "select id from public.admin_audit where target_user_id = $1 and action = 'delete_account' limit 1",
            { bind: [id], type: QueryTypes.SELECT },
        );
        if (!completed) {
            await db.query('delete from public.account_deletion_requests where target_user_id = $1', { bind: [id] });
            throw new ApiError(503, 'Deletion could not be confirmed. Refresh the account search before trying again.');
        }
        await cleanupPhotos(db).catch(() => console.warn('Deleted photo cleanup will be retried.'));
        return { status: 200 };
    }, true));
}
