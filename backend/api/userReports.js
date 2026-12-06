import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';

export function mountAdminUserReports(app, { authorized, db, readTargetId }) {
    app.get('/admin/api/user-reports', authorized(async (req, actor) => {
        const before = req.query.before == null ? null : readTargetId(req.query.before);
        const rows = await db.query(`
            select r.id, r.reported_id, r.source_list_id, r.reason, r.details, r.created_at, u.username
            from public.user_reports r join public.users u on u.id = r.reported_id
            where r.reviewed_at is null and ($2::boolean or r.reporter_id <> $1)
              and ($3::integer is null or r.id < $3)
            order by r.id desc limit 21
        `, { bind: [actor.id, actor.role === 'superadmin', before], type: QueryTypes.SELECT });
        return { status: 200, content: { reports: rows.slice(0, 20), next: rows.length > 20 ? rows[19].id : null } };
    }));

    app.patch('/admin/api/user-reports/:id', authorized(async (req, actor) => {
        if (req.body?.decision !== 'reviewed') throw new ApiError(400, 'Choose a report decision.');
        const id = readTargetId(req.params.id);
        const [report] = await db.query(`
            update public.user_reports set reviewed_at = now(), reviewed_by = $1, details = null
            where id = $2 and reviewed_at is null and ($3::boolean or reporter_id <> $1) returning id
        `, { bind: [actor.id, id, actor.role === 'superadmin'], type: QueryTypes.SELECT });
        if (!report) throw new ApiError(404, 'This report is no longer available for review.');
        return { status: 200 };
    }));
}
