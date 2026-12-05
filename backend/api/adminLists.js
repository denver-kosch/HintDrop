import { readFile } from 'node:fs/promises';
import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';
import { giftPhotoPath } from '../giftPhotos.js';
import { List } from '../models.js';
import { setAdultFlag } from './adultLists.js';
import { mountAdminListReports } from './listReports.js';

// Ordinary admins can moderate lists open to sharing or already shared.
// Private lists are restricted to the superadmin unless an eligible report is being reviewed.
const sharedList = `(l.is_shareable or exists (
    select 1 from public.userlists access
    where access.list_id = l.id and access.role <> 'owner' and access.archived_at is null
))`;
const canReview = (isRoot, report, appeal, actor) => `(
    (${report}::integer is null and ${appeal}::integer is null and (${isRoot}::boolean or ${sharedList})) or exists (
        select 1 from public.list_reports r where r.id = ${report} and r.list_id = l.id
            and r.reviewed_at is null and (${isRoot}::boolean or r.reporter_user_id <> ${actor})
    ) or exists (
        select 1 from public.list_appeals a where a.id = ${appeal} and a.list_id = l.id
            and a.reviewed_at is null and a.owner_user_id <> ${actor}
    )
)`;

const readReviewContext = (req, readTargetId) => {
    const reportId = req.query.reportId != null ? readTargetId(req.query.reportId) : null;
    const appealId = req.query.appealId != null ? readTargetId(req.query.appealId) : null;
    if (reportId && appealId) throw new ApiError(400, 'Open one report or appeal at a time.');
    return { reportId, appealId };
};
const notFound = () => new ApiError(404, 'List not found or not available for staff review.');

export function mountAdminLists(app, { authorized, db, readTargetId }) {
    mountAdminListReports(app, { authorized, db, readTargetId });
    app.get('/admin/api/lists', authorized(async (req, actor) => {
        const raw = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
        const query = raw.replace(/^[@#]/, '');
        if (!/^[a-z0-9_]{1,32}$/.test(query)) throw new ApiError(400, 'Enter an exact owner username or list ID.');
        const listId = !raw.startsWith('@') && /^\d{1,10}$/.test(query) && Number(query) <= 2147483647 ? Number(query) : null;
        const lists = await db.query(`
            select l.id, l.name, l.adult_by_owner, l.adult_by_staff, l.closed_at is not null as closed, u.username as owner
            from public.lists l
            join public.userlists m on m.list_id = l.id and m.role = 'owner' and m.archived_at is null
            join public.users u on u.id = m.user_id
            where (l.id = $1 or lower(u.username) = $2) and ($3::boolean or ${sharedList})
            order by l.id desc limit 25
        `, { bind: [listId, raw.startsWith('#') ? null : query, actor.role === 'superadmin'], type: QueryTypes.SELECT });
        return { status: 200, content: { lists } };
    }));

    app.get('/admin/api/lists/:id/contents', authorized(async (req, actor) => {
        const id = readTargetId(req.params.id);
        const { reportId, appealId } = readReviewContext(req, readTargetId);
        const rawPage = req.query.page ?? '1';
        if (typeof rawPage !== 'string' || !/^[1-9]\d{0,3}$/.test(rawPage)) throw new ApiError(400, 'Invalid page.');
        const page = Number(rawPage);
        const pageSize = 20;
        const [review] = await db.query(`
            select l.id, l.name, l.description, l.closed_at is not null as closed, coalesce((
                select json_agg(gifts order by gifts.id desc) from (
                    select g.id, g.name, g.description, g.price::text, g.quantity, g.url, g.has_image
                    from public.gifts g where g.list_id = l.id
                    order by g.id desc limit $3 offset $4
                ) gifts
            ), '[]'::json) as gifts
            from public.lists l where l.id = $1 and ${canReview('$2', '$5', '$6', '$7')}
        `, { bind: [id, actor.role === 'superadmin', pageSize + 1, (page - 1) * pageSize, reportId, appealId, actor.id], type: QueryTypes.SELECT });
        if (!review) throw notFound();
        const { gifts, ...list } = review;
        return { status: 200, content: { list, gifts: gifts.slice(0, pageSize), hasNext: gifts.length > pageSize && page < 9999 } };
    }));

    app.get('/admin/api/lists/:id/contents/:giftId/photo', authorized(async (req, actor, res) => {
        const id = readTargetId(req.params.id);
        const giftId = readTargetId(req.params.giftId);
        const { reportId, appealId } = readReviewContext(req, readTargetId);
        const [gift] = await db.query(`
            select g.id, g.image_version from public.gifts g
            join public.lists l on l.id = g.list_id
            where l.id = $1 and g.id = $2 and g.has_image and ${canReview('$3', '$4', '$5', '$6')}
        `, { bind: [id, giftId, actor.role === 'superadmin', reportId, appealId, actor.id], type: QueryTypes.SELECT });
        if (!gift) throw notFound();
        try {
            const photo = await readFile(giftPhotoPath(gift.id, gift.image_version));
            res.set('X-Content-Type-Options', 'nosniff').type('png').send(photo);
        } catch (error) {
            if (error.code === 'ENOENT') throw new ApiError(404, 'Gift photo not found.');
            throw error;
        }
    }));

    app.patch('/admin/api/lists/:id/adult', authorized(async (req, actor) => {
        const id = readTargetId(req.params.id);
        const { reportId, appealId } = readReviewContext(req, readTargetId);
        return db.transaction(async transaction => {
            const [accessible] = await db.query(`
                select l.id from public.lists l where l.id = $1 and ${canReview('$2', '$3', '$4', '$5')} for update
            `, { bind: [id, actor.role === 'superadmin', reportId, appealId, actor.id], type: QueryTypes.SELECT, transaction });
            if (!accessible) throw notFound();
            const list = await List.findByPk(id, { transaction });
            if (!list) throw notFound();
            setAdultFlag(list, 'adult_by_staff', req.body?.flagged);
            await list.save({ transaction });
            return { status: 200, content: { adult_by_staff: list.adult_by_staff } };
        });
    }));
}
