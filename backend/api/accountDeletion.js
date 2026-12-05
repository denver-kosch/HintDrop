import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';
import { SUPABASE_AUTH_URL } from '../config.js';
import { cleanDeletedPhotos } from '../deletedPhotos.js';

export const createAuthDeletion = secret => secret?.startsWith('sb_secret_') ? async id => {
    const response = await fetch(SUPABASE_AUTH_URL + '/auth/v1/admin/users/' + id, {
        method: 'DELETE',
        headers: { apikey: secret, 'Content-Type': 'application/json' },
        body: JSON.stringify({ should_soft_delete: false }),
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
    });
    if (!response.ok) throw new Error('Auth rejected account deletion');
} : undefined;

export async function checkDeletionTarget(db, { id, rootId, authUserId, transaction }) {
    const [target] = await db.query(`
        select u.auth_user_id, u.username, exists (
            select 1 from public.admin_grants a where a.user_id = u.id
        ) as staff
        from public.users u where u.id = $1
        ${transaction ? 'for update of u' : ''}
    `, { bind: [id], type: QueryTypes.SELECT, transaction });

    if (!target?.auth_user_id || (authUserId && target.auth_user_id !== authUserId)) {
        throw new ApiError(404, 'No linked account found.');
    }
    if (target.auth_user_id === rootId) throw new ApiError(409, 'The superadmin account is protected.');
    if (target.staff) throw new ApiError(409, 'Admin access must be removed before this account can be deleted.');
    return target;
}

export async function deleteLinkedAccount({
    db, deleteAuthUser, cleanupPhotos = cleanDeletedPhotos, id, actorId, rootId, username, reviewId, authUserId,
}) {
    if (!deleteAuthUser) throw new ApiError(503, 'Account deletion is not configured on this server.');
    const authId = await db.transaction(async transaction => {
        const target = await checkDeletionTarget(db, { id, rootId, authUserId, transaction });
        if (username !== target.username) throw new ApiError(400, 'Type the exact username to confirm.');
        if (reviewId) {
            const [pending] = await db.query('select id from public.admin_deletion_reviews where id = $1 and target_user_id = $2 for update',
                { bind: [reviewId, id], type: QueryTypes.SELECT, transaction });
            if (!pending) throw new ApiError(409, 'That request is no longer pending for this account.');
        }

        const [staged] = await db.query(`
            insert into public.account_deletion_requests (target_user_id, actor_user_id, confirmed_username, expires_at)
            values ($1, $2, $3, now() + interval '2 minutes')
            on conflict (target_user_id) do update set actor_user_id = excluded.actor_user_id,
                confirmed_username = excluded.confirmed_username, expires_at = excluded.expires_at
            where public.account_deletion_requests.expires_at <= now()
            returning target_user_id
        `, { bind: [id, actorId, username], type: QueryTypes.SELECT, transaction });
        if (!staged) throw new ApiError(409, 'A deletion is already in progress. Wait two minutes before trying again.');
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
        throw new ApiError(503, 'Deletion could not be confirmed. Wait two minutes before trying again.');
    }
    await cleanupPhotos(db).catch(() => console.warn('Deleted photo cleanup will be retried.'));
}
