import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';
import { sequelize } from '../models.js';

const categories = ['bug', 'suggestion', 'confusing'];
const dailyLimit = 5;

export async function submitFeedback(req, res, db = sequelize) {
    res.set('Cache-Control', 'private, no-store');
    const { category, message } = req.body ?? {};
    const feedback = typeof message === 'string' ? message.trim() : '';
    if (!categories.includes(category)) throw new ApiError(400, 'Choose a feedback category.');
    if (!feedback || feedback.length > 1500 || feedback.includes('\0')) {
        throw new ApiError(400, 'Enter feedback up to 1,500 characters.');
    }

    await db.transaction(async transaction => {
        // Serialize submissions so concurrent requests cannot exceed the per-account limit.
        const [user] = await db.query('select id from public.users where id = $1 for no key update',
            { bind: [req.user.id], type: QueryTypes.SELECT, transaction });
        if (!user) throw new ApiError(401, 'Sign in again to send feedback.');
        const [recent] = await db.query(`
            select count(*)::int as count from public.app_feedback
            where user_id = $1 and created_at > now() - interval '1 day'
        `, { bind: [user.id], type: QueryTypes.SELECT, transaction });
        if (recent.count >= dailyLimit) throw new ApiError(429, 'You have reached the daily feedback limit. Try again tomorrow.');
        await db.query(`
            insert into public.app_feedback (user_id, category, message) values ($1, $2, $3)
        `, { bind: [user.id, category, feedback], transaction });
    });
    return { status: 201 };
}

export function mountAdminFeedback(app, { authorized, db, readTargetId }) {
    app.get('/admin/api/feedback', authorized(async req => {
        const { before, status = 'pending' } = req.query;
        if (!['pending', 'reviewed'].includes(status)) throw new ApiError(400, 'Invalid feedback filter.');
        const cursor = before == null ? null : readTargetId(before);
        const rows = await db.query(`
            select f.id, u.username, f.category, f.message, f.created_at, f.reviewed_at
            from public.app_feedback f join public.users u on u.id = f.user_id
            where (f.reviewed_at is not null) = $1::boolean and ($2::int is null or f.id < $2)
            order by f.id desc limit 21
        `, { bind: [status === 'reviewed', cursor], type: QueryTypes.SELECT });
        return { status: 200, content: { feedback: rows.slice(0, 20), next: rows.length > 20 ? rows[19].id : null } };
    }));

    app.patch('/admin/api/feedback/:id', authorized(async (req, actor) => {
        if (req.body?.reviewed !== true) throw new ApiError(400, 'Confirm that this feedback was reviewed.');
        const id = readTargetId(req.params.id);
        const [review] = await db.query(`
            update public.app_feedback set reviewed_at = now(), reviewed_by = $1
            where id = $2 and reviewed_at is null returning id
        `, { bind: [actor.id, id], type: QueryTypes.SELECT });
        if (!review) throw new ApiError(404, 'This feedback is no longer pending.');
        return { status: 200 };
    }));
}
