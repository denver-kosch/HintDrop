import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';
import { sequelize } from '../models.js';
import { checkListOpen } from './adultLists.js';
import { recordListStrike } from './moderationStrikes.js';

const reasons = ['unmarked_adult', 'unsafe', 'spam', 'other'];

export const reportList = async (req, res, db = sequelize) => {
    res.set('Cache-Control', 'private, no-store');
    const listId = Number(req.params.listId);
    if (!/^\d+$/.test(req.params.listId) || !Number.isInteger(listId) || listId < 1 || listId > 2147483647) {
        throw new ApiError(404, 'List not found.');
    }
    const { reason, details } = req.body ?? {};
    if (!reasons.includes(reason)) throw new ApiError(400, 'Choose a reason for your report.');
    if (details != null && typeof details !== 'string') throw new ApiError(400, 'Enter report details as text.');
    const note = details?.trim() || null;
    if (note?.includes('\0')) throw new ApiError(400, 'Remove unsupported characters from the details.');
    if (note && note.length > 500) throw new ApiError(400, 'Keep details at or under 500 characters.');
    if (!note && reason === 'other') throw new ApiError(400, 'Add a short note about what you are reporting.');

    return db.transaction(async transaction => {
        // Take locks in the same order as account deletion: user, then list.
        const [reporter] = await db.query('select id from public.users where id = $1 for key share',
            { bind: [req.user.id], type: QueryTypes.SELECT, transaction });
        if (!reporter) throw new ApiError(404, 'List not found or access denied.');
        const [list] = await db.query('select id, closed_at from public.lists where id = $1 for share',
            { bind: [listId], type: QueryTypes.SELECT, transaction });
        if (!list) throw new ApiError(404, 'List not found or access denied.');
        const [membership] = await db.query(`
            select id from public.userlists where user_id = $1 and list_id = $2
              and role in ('viewer', 'editor') and archived_at is null
            for update
        `, { bind: [req.user.id, listId], type: QueryTypes.SELECT, transaction });
        if (!membership) throw new ApiError(404, 'List not found or access denied.');
        checkListOpen(list);

        // A recipient can report from the 18+ warning without opening the list.
        const [report] = await db.query(`
            insert into public.list_reports (list_id, reporter_user_id, reason, details)
            values ($1, $2, $3, $4)
            on conflict (list_id, reporter_user_id) where reviewed_at is null do nothing
            returning id
        `, { bind: [listId, req.user.id, reason, note], type: QueryTypes.SELECT, transaction });
        return { status: report ? 201 : 200, content: { alreadyReported: !report } };
    });
};

export function mountAdminListReports(app, { authorized, db, readTargetId }) {
    app.get('/admin/api/list-reports', authorized(async (req, actor) => {
        const before = req.query.before != null ? readTargetId(req.query.before) : null;
        const reports = await db.query(`
            select r.id, r.reason, r.details, r.created_at,
                   l.id as list_id, l.name, l.adult_by_owner, l.adult_by_staff, l.closed_at is not null as closed, u.username as owner, r.reporter_user_id = $1 as own_report
            from public.list_reports r
            join public.lists l on l.id = r.list_id
            join public.userlists m on m.list_id = l.id and m.role = 'owner' and m.archived_at is null
            join public.users u on u.id = m.user_id
            where r.reviewed_at is null and ($3::boolean or r.reporter_user_id <> $1)
              and ($2::integer is null or r.id < $2)
            order by r.id desc limit 21
        `, { bind: [actor.id, before, actor.role === 'superadmin'], type: QueryTypes.SELECT });
        return { status: 200, content: { reports: reports.slice(0, 20), next: reports.length > 20 ? reports[19].id : null } };
    }));

    app.patch('/admin/api/list-reports/:id', authorized(async (req, actor) => {
        const id = readTargetId(req.params.id);
        const decision = req.body?.decision;
        if (!['close_list', 'dismiss', 'confirm_violation'].includes(decision)) throw new ApiError(400, 'Choose a report decision.');

        return db.transaction(async transaction => {
            const [reporter] = await db.query(`
                select u.id, m.user_id as owner_id
                from public.list_reports r
                join public.users u on u.id = r.reporter_user_id
                join public.userlists m on m.list_id = r.list_id and m.role = 'owner' and m.archived_at is null
                join public.users owner on owner.id = m.user_id
                where r.id = $1 and r.reviewed_at is null and ($3::boolean or r.reporter_user_id <> $2)
                for key share of u, owner
            `, { bind: [id, actor.id, actor.role === 'superadmin'], type: QueryTypes.SELECT, transaction });
            if (!reporter) throw new ApiError(404, 'This report is no longer available for review.');
            // Lock the list before changing the report, as submission also locks the list first.
            const [target] = await db.query(`
                select l.id, l.closed_at from public.lists l join public.list_reports r on r.list_id = l.id
                where r.id = $1 and r.reviewed_at is null and ($3::boolean or r.reporter_user_id <> $2)
                for update of l
            `, { bind: [id, actor.id, actor.role === 'superadmin'], type: QueryTypes.SELECT, transaction });
            if (!target) throw new ApiError(404, 'This report is no longer available for review.');
            if (decision === 'confirm_violation' && target.closed_at) {
                throw new ApiError(409, 'This list is already closed. Resolve the report as closed.');
            }

            const [report] = await db.query(`
                update public.list_reports
                set reviewed_at = now(), reviewed_by_user_id = $1, decision = $3, details = null
                where id = $2 and reviewed_at is null and ($4::boolean or reporter_user_id <> $1)
                returning reporter_user_id, reason, created_at
            `, { bind: [actor.id, id, decision, actor.role === 'superadmin'], type: QueryTypes.SELECT, transaction });
            if (!report) throw new ApiError(404, 'This report is no longer available for review.');
            if (decision === 'close_list') {
                const [closed] = await db.query(
                    'update public.lists set closed_at = now() where id = $1 and closed_at is null returning id',
                    { bind: [target.id], type: QueryTypes.SELECT, transaction },
                );
                if (closed) {
                    await db.query('delete from public.list_invites where list_id = $1 and used_at is null',
                        { bind: [target.id], transaction });
                }
            }
            if (decision !== 'dismiss' && !target.closed_at) {
                await recordListStrike(db, transaction, {
                    listId: target.id, ownerId: reporter.owner_id, reportId: id, report, outcome: decision, actorId: actor.id,
                });
            }
            await db.query('insert into public.list_report_updates (reporter_user_id, decision) values ($1, $2)',
                { bind: [report.reporter_user_id, decision], transaction });
            return { status: 200 };
        });
    }));
}

export const getReportUpdates = async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const updates = await sequelize.query(`
        select id, decision, reviewed_at from public.list_report_updates
        where reporter_user_id = $1 order by id desc limit 30
    `, { bind: [req.user.id], type: QueryTypes.SELECT });
    return { status: 200, content: { updates } };
};

export const dismissReportUpdate = async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const id = Number(req.params.id);
    if (!/^\d+$/.test(req.params.id) || !Number.isInteger(id) || id < 1 || id > 2147483647) {
        throw new ApiError(404, 'Report update not found.');
    }
    await sequelize.query('delete from public.list_report_updates where id = $1 and reporter_user_id = $2',
        { bind: [id, req.user.id] });
    return { status: 200 };
};
