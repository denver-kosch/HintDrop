import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';
import { sequelize } from '../models.js';

const readId = value => {
    if (typeof value !== 'string' || !/^\d{1,10}$/.test(value) || Number(value) < 1 || Number(value) > 2147483647) {
        throw new ApiError(400, 'Invalid ID.');
    }
    return Number(value);
};
const noStore = res => res.set('Cache-Control', 'private, no-store');
const closedOwner = async (db, listId, userId, transaction) => {
    const [list] = await db.query(`
        select l.id from public.lists l
        join public.userlists m on m.list_id = l.id
        where l.id = $1 and l.closed_at is not null and m.user_id = $2
          and m.role = 'owner' and m.archived_at is null
        ${transaction ? 'for update of l' : ''}
    `, { bind: [listId, userId], type: QueryTypes.SELECT, transaction });
    if (!list) throw new ApiError(404, 'Closed list not found or access denied.');
};

export async function getListAppeal(req, res) {
    noStore(res);
    const listId = readId(req.params.listId);
    await closedOwner(sequelize, listId, req.user.id);
    const [appeal] = await sequelize.query(`
        select decision, created_at, reviewed_at from public.list_appeals
        where list_id = $1 and owner_user_id = $2 order by id desc limit 1
    `, { bind: [listId, req.user.id], type: QueryTypes.SELECT });
    return { status: 200, content: { appeal: appeal ?? null } };
}

export async function submitListAppeal(req, res, db = sequelize) {
    noStore(res);
    const listId = readId(req.params.listId);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (!note || note.length > 500 || note.includes('\0')) {
        throw new ApiError(400, 'Explain your appeal in 1 to 500 characters.');
    }
    return db.transaction(async transaction => {
        // Match account deletion's lock order: profile, then list.
        const [owner] = await db.query('select id from public.users where id = $1 for key share',
            { bind: [req.user.id], type: QueryTypes.SELECT, transaction });
        if (!owner) throw new ApiError(404, 'Closed list not found or access denied.');
        await closedOwner(db, listId, req.user.id, transaction);
        const [appeal] = await db.query(`
            insert into public.list_appeals (list_id, owner_user_id, note)
            values ($1, $2, $3) on conflict (list_id) where decision is null do nothing returning id
        `, { bind: [listId, req.user.id, note], type: QueryTypes.SELECT, transaction });
        if (!appeal) throw new ApiError(409, 'There is already an appeal waiting for review.', 'APPEAL_PENDING');
        return { status: 201 };
    });
}

export async function getAppealUpdates(req, res) {
    noStore(res);
    const updates = await sequelize.query(`
        select id, decision, reviewed_at from public.list_appeals
        where owner_user_id = $1 and dismissed_at is null and decision is not null order by id desc limit 20
    `, { bind: [req.user.id], type: QueryTypes.SELECT });
    return { status: 200, content: { updates } };
}

export async function dismissAppealUpdate(req, res) {
    noStore(res);
    const id = readId(req.params.id);
    const [update] = await sequelize.query(`
        update public.list_appeals set dismissed_at = coalesce(dismissed_at, now())
        where id = $1 and owner_user_id = $2 and decision is not null returning id
    `, { bind: [id, req.user.id], type: QueryTypes.SELECT });
    if (!update) throw new ApiError(404, 'Update not found.');
    return { status: 200 };
}

export function mountListAppealAdminRoutes(app, { authorized, db = sequelize }) {
    app.get('/admin/api/list-appeals', authorized(async (req, actor) => {
        const before = req.query.before != null ? readId(req.query.before) : null;
        const appeals = await db.query(`
            select a.id, a.list_id, a.note, a.created_at, l.name, l.adult_by_owner, l.adult_by_staff,
                   true as closed, u.username as owner
            from public.list_appeals a
            join public.lists l on l.id = a.list_id and l.closed_at is not null
            join public.users u on u.id = a.owner_user_id
            where a.decision is null and a.owner_user_id <> $1 and ($2::integer is null or a.id < $2)
            order by a.id desc limit 21
        `, { bind: [actor.id, before], type: QueryTypes.SELECT });
        return { status: 200, content: { appeals: appeals.slice(0, 20), next: appeals.length > 20 ? appeals[19].id : null } };
    }));

    app.patch('/admin/api/list-appeals/:id', authorized(async (req, actor) => {
        const id = readId(req.params.id);
        const decision = req.body?.decision;
        if (decision !== 'reopen' && decision !== 'uphold') throw new ApiError(400, 'Choose an appeal decision.');

        return db.transaction(async transaction => {
            const unavailable = new ApiError(404, 'This appeal is no longer available for review.');
            // Report decisions also lock the parent list before updating moderation state.
            const [list] = await db.query(`
                select l.id from public.lists l join public.list_appeals a on a.list_id = l.id
                where a.id = $1 and a.owner_user_id <> $2 and a.decision is null and l.closed_at is not null
                for update of l
            `, { bind: [id, actor.id], type: QueryTypes.SELECT, transaction });
            if (!list) throw unavailable;
            const [appeal] = await db.query(`
                update public.list_appeals set decision = $1, reviewed_at = now(), reviewed_by_user_id = $2, note = null
                where id = $3 and owner_user_id <> $2 and decision is null returning id
            `, { bind: [decision, actor.id, id], type: QueryTypes.SELECT, transaction });
            if (!appeal) throw unavailable;
            if (decision === 'reopen') {
                await db.query('update public.lists set closed_at = null, updated_at = now() where id = $1',
                    { bind: [list.id], transaction });
            }
            return { status: 200 };
        });
    }));
}
