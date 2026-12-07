import { QueryTypes } from 'sequelize';
import { ApiError, asyncHandler } from '../functions.js';
import { sequelize } from '../models.js';
import { getSupabaseUser } from './supabaseAuth.js';
import { mountAdminLists } from './adminLists.js';
import { mountAdminFeedback } from './feedback.js';
import { mountModerationStrikes } from './moderationStrikes.js';
import { mountAdminUserReports } from './userReports.js';
import { mountListAppealAdminRoutes } from './listAppeals.js';
import { mountDeletionReviews } from './adminReviews.js';
import { googleProfilePhoto } from './adminPhotos.js';
import { withNameInitials } from '../profileNames.js';
import { activeSuspension } from '../accountSuspension.js';
import { createAuthDeletion, deleteLinkedAccount } from './accountDeletion.js';

const suspensionDays = { '1-week': 7, '30-days': 30, indefinite: null };

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const readTargetId = value => {
    if (!/^\d+$/.test(value ?? '') || Number(value) < 1 || Number(value) > 2147483647) {
        throw new ApiError(400, 'Invalid account ID');
    }
    return Number(value);
};

export function mountAdminRoutes(app, {
    superadminId, deleteKey, verifyUser = getSupabaseUser, db = sequelize,
    deleteAuthUser = createAuthDeletion(deleteKey), cleanupPhotos,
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
            where u.auth_user_id = $1::uuid and not ${activeSuspension}
        `, { bind: [login.id, rootId], type: QueryTypes.SELECT });
        if (!actor || actor.role === 'user' || (ownerOnly && actor.role !== 'superadmin')) {
            throw new ApiError(403, 'You do not have permission to use this admin tool.');
        }
        return handler(req, actor, res);
    });

    mountDeletionReviews(app, { authorized, db, rootId, readTargetId });

    app.get('/admin/api/me', authorized((_req, actor) => ({
        status: 200,
        content: { role: actor.role, canDelete: actor.role === 'superadmin' && Boolean(deleteAuthUser), supportsSuspensionTerms: true },
    })));

    app.get('/admin/api/accounts', authorized(async (req, actor) => {
        const query = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
        const roleFilter = req.query.role ?? 'all';
        // Keep the old Suspended filter working for older dashboards.
        const filter = roleFilter === 'suspended' ? 'all' : roleFilter;
        const status = req.query.status ?? (roleFilter === 'suspended' ? 'suspended' : 'all');
        const rawPage = req.query.page ?? '1';
        if (query.length === 1 || query.length > 120) throw new ApiError(400, 'Enter 2 to 120 characters.');
        if (!['all', 'staff', 'user', 'admin', 'superadmin'].includes(filter)) throw new ApiError(400, 'Invalid account type.');
        if (!['all', 'active', 'suspended'].includes(status)) throw new ApiError(400, 'Invalid account status.');
        if (typeof rawPage !== 'string' || !/^[1-9]\d{0,3}$/.test(rawPage)) throw new ApiError(400, 'Invalid page.');
        const page = Number(rawPage);
        const pageSize = 20;
        // Treat wildcard characters as normal search text.
        const pattern = query.replace(/[\\%_]/g, '\\$&') + '%';
        const accounts = await db.query(`
            with directory as (
                select u.id, u.username, u.created_at, u.suspended_at, u.suspended_until, u.auth_user_id, u.first_name, u.last_name,
                       case when u.has_pfp then '/images/profilePic/' || u.id || '.png?v=' || coalesce(u.pfp_version, 0) end as "profilePic",
                       case when $3::boolean then u.email else null end as email,
                       case when u.auth_user_id = $2::uuid then 'superadmin'
                            when a.user_id is not null then 'admin' else 'user' end as role
                from public.users u
                left join public.admin_grants a on a.user_id = u.id
                where u.auth_user_id is not null
                  and (lower(u.username) like $1 or ($3::boolean and lower(u.email) like $1))
            )
            select u.id, u.username, u.email, u.role, u.created_at, u.suspended_at, u.suspended_until, u."profilePic", u.first_name, u.last_name,
                   ${googleProfilePhoto} as "signInPhoto"
            from directory u
            where ($4 = 'all' or ($4 = 'staff' and role in ('admin', 'superadmin')) or role = $4)
              and ($7 = 'all' or ($7 = 'suspended' and ${activeSuspension}) or ($7 = 'active' and not ${activeSuspension}))
            order by case when $1 <> '%' then username end, created_at desc, id desc
            limit $5 offset $6
        `, { bind: [pattern, rootId, actor.role === 'superadmin', filter, pageSize + 1, (page - 1) * pageSize, status], type: QueryTypes.SELECT });
        return { status: 200, content: { accounts: accounts.slice(0, pageSize).map(withNameInitials), hasNext: accounts.length > pageSize && page < 9999 } };
    }));

    mountAdminLists(app, { authorized, db, readTargetId });
    mountAdminUserReports(app, { authorized, db, readTargetId });
    mountAdminFeedback(app, { authorized, db, readTargetId });
    mountModerationStrikes(app, { authorized, db, readTargetId });
    mountListAppealAdminRoutes(app, { authorized, db });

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
                `select auth_user_id, ${activeSuspension} as suspended from public.users u where id = $1 for update`,
                { bind: [id], type: QueryTypes.SELECT, transaction },
            );
            if (!target?.auth_user_id) throw new ApiError(404, 'No linked account found.');
            if (target.auth_user_id === rootId) throw new ApiError(409, 'The superadmin role cannot be changed here.');
            if (role === 'admin' && target.suspended) throw new ApiError(409, 'Restore this account before giving it admin access.');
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
        const term = req.body?.term === undefined ? 'indefinite' : req.body.term;
        if (suspended && (typeof term !== 'string' || !Object.hasOwn(suspensionDays, term))) {
            throw new ApiError(400, 'Choose 1 week, 30 days, or indefinite.');
        }
        if (!suspended && actor.role !== 'superadmin') throw new ApiError(403, 'Only the superadmin can restore access.');

        return db.transaction(async transaction => {
            // The role-change handler takes the same lock before granting admin access.
            const [target] = await db.query(`
                select auth_user_id, suspended_at, suspended_until, ${activeSuspension} as suspended
                from public.users u where id = $1 for update
            `, { bind: [id], type: QueryTypes.SELECT, transaction });
            if (!target?.auth_user_id) throw new ApiError(404, 'No linked account found.');
            if (target.auth_user_id === rootId) throw new ApiError(409, 'The superadmin account is protected.');
            const [admin] = await db.query('select user_id from public.admin_grants where user_id = $1',
                { bind: [id], type: QueryTypes.SELECT, transaction });
            if (admin && actor.role !== 'superadmin') throw new ApiError(403, 'Only the superadmin can suspend an admin.');
            let adminRemoved = false;
            if (admin && (suspended || target.suspended)) {
                await db.query('delete from public.admin_grants where user_id = $1',
                    { bind: [id], transaction });
                await db.query('insert into public.admin_audit (actor_user_id, target_user_id, action) values ($1, $2, $3)',
                    { bind: [actor.id, id, 'revoke_admin'], transaction });
                adminRemoved = true;
            }

            let suspension = { suspended_at: target.suspended_at, suspended_until: target.suspended_until };
            if (target.suspended !== suspended) {
                const days = suspended ? suspensionDays[term] : null;
                const [updated] = await db.query(`
                    update public.users
                    set suspended_at = case when $2::boolean then now() else null end,
                        suspended_until = now() + $3::integer * interval '24 hours'
                    where id = $1 returning suspended_at, suspended_until
                `, { bind: [id, suspended, days], type: QueryTypes.SELECT, transaction });
                suspension = updated;
                await db.query('insert into public.admin_audit (actor_user_id, target_user_id, action) values ($1, $2, $3)',
                    { bind: [actor.id, id, suspended ? 'suspend_account' : 'restore_account'], transaction });
            }
            const role = admin && !adminRemoved ? 'admin' : 'user';
            return { status: 200, content: { ...suspension, role, adminRemoved } };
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
                   (select count(*) from public.gift_reservations r where r.user_id = u.id)::integer as reservations
            from public.users u where u.id = $1 and u.auth_user_id is not null
        `, { bind: [id, rootId], type: QueryTypes.SELECT });
        if (!impact) throw new ApiError(404, 'No linked account found.');
        if (impact.protected) throw new ApiError(409, 'The superadmin account is protected.');
        const { username, ownedLists, sharedLists, memberships, reservations } = impact;
        return { status: 200, content: { impact: { username, ownedLists, sharedLists, memberships, reservations } } };
    }, true));

    app.delete('/admin/api/accounts/:id', authorized(async (req, actor) => {
        const id = readTargetId(req.params.id);
        const reviewId = req.body?.reviewId != null ? readTargetId(String(req.body.reviewId)) : null;
        await deleteLinkedAccount({
            db, deleteAuthUser, cleanupPhotos, id, actorId: actor.id, rootId,
            username: req.body?.username, reviewId,
        });
        return { status: 200 };
    }, true));
}
