import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';
import { googleProfilePhoto } from './adminPhotos.js';
import { withNameInitials } from '../profileNames.js';
import { isSuspended } from '../accountSuspension.js';

export function mountDeletionReviews(app, { authorized, db, rootId, readTargetId }) {
    app.post('/admin/api/accounts/:id/deletion-request', authorized(async (req, actor) => {
        if (actor.role !== 'admin') throw new ApiError(403, 'Only admins submit deletion requests.');
        const id = readTargetId(req.params.id);
        const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
        if (!reason || reason.length > 500) throw new ApiError(400, 'Enter a reason up to 500 characters.');

        return db.transaction(async transaction => {
            // Check that the requester is still an active admin while verifying the target.
            const people = await db.query(`
                select id, auth_user_id, suspended_at, suspended_until from public.users where id in ($1, $2) order by id for update
            `, { bind: [id, actor.id], type: QueryTypes.SELECT, transaction });
            const target = people.find(user => user.id === id);
            const requester = people.find(user => user.id === actor.id);
            const staff = await db.query('select user_id from public.admin_grants where user_id in ($1, $2)',
                { bind: [id, actor.id], type: QueryTypes.SELECT, transaction });
            if (!requester || isSuspended(requester) || !staff.some(row => row.user_id === actor.id)) {
                throw new ApiError(403, 'Only active admins can submit deletion requests.');
            }
            if (!target?.auth_user_id) throw new ApiError(404, 'No linked account found.');
            if (target.auth_user_id === rootId || staff.some(row => row.user_id === id)) {
                throw new ApiError(403, 'Staff accounts cannot be requested for deletion.');
            }

            const [review] = await db.query(`
                insert into public.admin_deletion_reviews (target_user_id, requested_by_user_id, reason)
                values ($1, $2, $3) on conflict (target_user_id) do nothing returning id
            `, { bind: [id, actor.id, reason], type: QueryTypes.SELECT, transaction });
            if (!review) throw new ApiError(409, 'This account already has a pending deletion request.');
            await db.query("insert into public.admin_audit (actor_user_id, target_user_id, action) values ($1, $2, 'request_deletion')",
                { bind: [actor.id, id], transaction });
            return { status: 201, content: { id: review.id } };
        });
    }));

    app.get('/admin/api/accounts/:id/deletion-request', authorized(async req => {
        const id = readTargetId(req.params.id);
        const [review] = await db.query('select id from public.admin_deletion_reviews where target_user_id = $1',
            { bind: [id], type: QueryTypes.SELECT });
        return { status: 200, content: { pending: Boolean(review) } };
    }));

    app.get('/admin/api/deletion-requests/count', authorized(async () => {
        const [row] = await db.query('select count(*)::integer as count from public.admin_deletion_reviews',
            { type: QueryTypes.SELECT });
        return { status: 200, content: { count: row.count } };
    }, true));

    app.get('/admin/api/deletion-requests', authorized(async () => {
        const requests = await db.query(`
            select r.id, r.reason, r.created_at, r.requested_by_user_id, requester.username as requested_by_username,
                   json_build_object('id', u.id, 'username', u.username, 'email', u.email, 'created_at', u.created_at,
                       'suspended_at', u.suspended_at, 'suspended_until', u.suspended_until, 'first_name', u.first_name, 'last_name', u.last_name,
                       'profilePic', case when u.has_pfp then '/images/profilePic/' || u.id || '.png?v=' || coalesce(u.pfp_version, 0) end,
                       'signInPhoto', ${googleProfilePhoto},
                       'role',
                       case when u.auth_user_id = $1::uuid then 'superadmin'
                            when a.user_id is not null then 'admin' else 'user' end) as account
            from public.admin_deletion_reviews r
            join public.users u on u.id = r.target_user_id
            left join public.users requester on requester.id = r.requested_by_user_id
            left join public.admin_grants a on a.user_id = u.id
            order by r.id limit 50
        `, { bind: [rootId], type: QueryTypes.SELECT });
        return { status: 200, content: { requests: requests.map(({ account, ...request }) => ({
            ...request, account: withNameInitials(account),
        })) } };
    }, true));

    app.post('/admin/api/deletion-requests/:id/dismiss', authorized(async (req, actor) => {
        const id = readTargetId(req.params.id);
        return db.transaction(async transaction => {
            const [target] = await db.query(`
                select u.id from public.admin_deletion_reviews r join public.users u on u.id = r.target_user_id
                where r.id = $1 for update of u
            `, { bind: [id], type: QueryTypes.SELECT, transaction });
            if (!target) throw new ApiError(404, 'That request is no longer pending.');
            const [started] = await db.query(
                'select target_user_id from public.account_deletion_requests where target_user_id = $1 and expires_at > now()',
                { bind: [target.id], type: QueryTypes.SELECT, transaction },
            );
            if (started) throw new ApiError(409, 'Account deletion is already in progress.');
            const [dismissed] = await db.query('delete from public.admin_deletion_reviews where id = $1 returning id',
                { bind: [id], type: QueryTypes.SELECT, transaction });
            if (!dismissed) throw new ApiError(404, 'That request is no longer pending.');
            await db.query("insert into public.admin_audit (actor_user_id, target_user_id, action) values ($1, $2, 'dismiss_deletion_request')",
                { bind: [actor.id, target.id], transaction });
            return { status: 200 };
        });
    }, true));
}
