import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { QueryTypes } from 'sequelize';
import { mountAdminListReports } from '../api/listReports.js';
import { mountModerationStrikes } from '../api/moderationStrikes.js';
import { List, User, UserList, sequelize } from '../models.js';

assert.equal(process.env.DB_NAME, 'hintdrop_requests_test');
assert.match(process.env.DB_HOST, /^\/tmp\/hintdrop-requests\./);
const run = (sql, bind) => sequelize.query(sql, { bind, type: QueryTypes.SELECT });
const handlers = new Map();
const app = {
    get: (path, handler) => handlers.set('GET ' + path, handler),
    patch: (path, handler) => handlers.set('PATCH ' + path, handler),
};
const authorized = (handler, ownerOnly) => async (req, actor) => {
    if (!['admin', 'superadmin'].includes(actor.role) || (ownerOnly && actor.role !== 'superadmin')) {
        throw Object.assign(new Error('Forbidden'), { status: 403 });
    }
    return handler(req, actor);
};

try {
    await sequelize.query('create role anon; create role authenticated');
    for (const file of ['20261205173000_add_list_reports.sql', '20261205181000_add_report_decisions.sql', '20261206022000_add_moderation_strikes.sql']) {
        await sequelize.query(await readFile(new URL('../../supabase/migrations/' + file, import.meta.url), 'utf8'));
    }
    const deps = { db: sequelize, authorized, readTargetId: Number };
    mountAdminListReports(app, deps);
    mountModerationStrikes(app, deps);
    const [owner, reporter, another, staff, root] = await Promise.all(['owner', 'reporter', 'another', 'staff', 'root'].map(username =>
        User.create({ username, email: username + '@example.test', password_hash: 'unused' })));
    const admin = { id: staff.id, role: 'admin' };
    const superadmin = { id: root.id, role: 'superadmin' };
    const makeList = async name => {
        const list = await List.create({ name, is_shareable: true });
        await UserList.create({ list_id: list.id, user_id: owner.id, role: 'owner' });
        return list.id;
    };
    const report = async (listId, userId) => {
        const [row] = await run("insert into public.list_reports (list_id, reporter_user_id, reason) values ($1, $2, 'unmarked_adult') returning id", [listId, userId]);
        return row.id;
    };
    const review = (id, decision, actor = admin) => handlers.get('PATCH /admin/api/list-reports/:id')({ params: { id }, body: { decision } }, actor);
    const history = (actor = admin, query = {}) => handlers.get('GET /admin/api/strikes')({ query }, actor);
    const voidStrike = (id, actor) => handlers.get('PATCH /admin/api/strikes/:id')({ params: { id }, body: { decision: 'void' } }, actor);

    await assert.rejects(history({ id: reporter.id, role: 'user' }), { status: 403 });
    const first = await makeList('Birthday');
    const firstReport = await report(first, reporter.id);
    const duplicate = await report(first, another.id);
    const stillPending = await report(first, root.id);
    assert.equal((await history()).content.strikes.length, 0);
    await assert.rejects(review(firstReport, 'confirm_violation', { id: reporter.id, role: 'admin' }), { status: 404 });
    await Promise.all([review(firstReport, 'confirm_violation'), review(duplicate, 'confirm_violation')]);
    let strikes = (await history(admin, { username: '@OWNER' })).content.strikes;
    assert.equal(strikes.length, 1, 'overlapping reports about the same list count once');
    assert.equal(strikes[0].active, 1);
    assert.equal(strikes[0].recent, 1);
    assert.equal((await List.findByPk(first)).closed_at, null);
    assert.equal((await run("select id from public.list_report_updates where decision = 'confirm_violation'")).length, 2);
    await assert.rejects(review(firstReport, 'confirm_violation'), { status: 404 });

    const second = await makeList('Holidays');
    await review(await report(second, reporter.id), 'close_list');
    await review(await report(second, another.id), 'close_list');
    const third = await makeList('Dismissed');
    await review(await report(third, reporter.id), 'dismiss');
    strikes = (await history()).content.strikes;
    assert.equal(strikes.length, 2, 'a repeat incident counts, a dismissed report does not');
    assert.equal(strikes[0].active, 2);
    assert((await List.findByPk(second)).closed_at instanceof Date);

    await assert.rejects(voidStrike(strikes[1].id, admin), { status: 403 });
    await voidStrike(strikes[1].id, superadmin);
    await review(stillPending, 'confirm_violation');
    strikes = (await history()).content.strikes;
    assert.equal(strikes[0].active, 1);
    assert(strikes[1].voided_at instanceof Date);
    assert.equal(strikes[1].recent, 1);
    assert.equal(strikes.length, 2, 'a pending duplicate cannot bring a voided incident back');
    await List.destroy({ where: { id: first } });
    assert.equal((await history()).content.strikes.length, 2, 'history remains when the list is deleted');
    assert.equal((await history(admin, { username: 'unknown' })).content.strikes.length, 0);
    console.log('Moderation strike smoke tests passed.');
} finally {
    await sequelize.close();
}
