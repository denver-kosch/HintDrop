import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';

export async function recordListStrike(db, transaction, { listId, ownerId, reportId, report, outcome, actorId }) {
    // Reviews already hold the list lock. Reports waiting on the same incident count only once.
    await db.query(`
        insert into public.moderation_strikes (user_id, list_id, report_id, reason, outcome, recorded_by, created_at)
        select $1, $2, $3, $4, $5, $6, clock_timestamp()
        where not exists (
            select 1 from public.moderation_strikes
            where user_id = $1 and list_id = $2 and created_at >= $7
        )
        on conflict (report_id) do nothing
    `, { bind: [ownerId, listId, reportId, report.reason, outcome, actorId, report.created_at], transaction });
}

export function mountModerationStrikes(app, { authorized, db, readTargetId }) {
    app.get('/admin/api/strikes', authorized(async req => {
        const { before, username } = req.query;
        if (username != null && (typeof username !== 'string' || username.length > 33)) {
            throw new ApiError(400, 'Enter a valid username.');
        }
        const name = username?.trim().replace(/^@/, '') || null;
        const cursor = before == null ? null : readTargetId(before);
        const rows = await db.query(`
            select s.id, s.list_id, s.reason, s.outcome, s.created_at, s.voided_at, u.username,
                   count.active, count.recent
            from public.moderation_strikes s
            join public.users u on u.id = s.user_id
            cross join lateral (
                select count(*)::int as active,
                       count(*) filter (where recent.created_at >= now() - interval '90 days')::int as recent
                from public.moderation_strikes recent
                where recent.user_id = s.user_id and recent.voided_at is null
            ) count
            where ($1::text is null or lower(u.username) = lower($1))
              and ($2::int is null or s.id < $2)
            order by s.id desc limit 21
        `, { bind: [name, cursor], type: QueryTypes.SELECT });
        return { status: 200, content: { strikes: rows.slice(0, 20), next: rows.length > 20 ? rows[19].id : null } };
    }));

    app.patch('/admin/api/strikes/:id', authorized(async (req, actor) => {
        if (req.body?.decision !== 'void') throw new ApiError(400, 'Choose a strike decision.');
        const id = readTargetId(req.params.id);
        const [strike] = await db.query(`
            update public.moderation_strikes set voided_at = now(), voided_by = $1
            where id = $2 and voided_at is null returning id
        `, { bind: [actor.id, id], type: QueryTypes.SELECT });
        if (!strike) throw new ApiError(404, 'This strike is no longer active.');
        return { status: 200 };
    }, true));
}
