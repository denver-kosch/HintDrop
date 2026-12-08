import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { QueryTypes } from 'sequelize';
import { User, sequelize } from '../models.js';
import { mountAdminUserReports } from '../api/userReports.js';

assert.equal(process.env.DB_NAME, 'hintdrop_requests_test', 'Use a disposable database.');
assert.equal(process.env.SERVER_HOST, '127.0.0.1');
assert.equal(process.env.SUPABASE_AUTH_URL, '');
const base = 'http://127.0.0.1:' + process.env.SERVER_PORT;
let owner, recipient, stranger, separate;
const call = async (actor, route, code, method = 'GET', body) => {
    const response = await fetch(base + route, {
        method, headers: {
            ...(actor ? { Authorization: 'Bearer ' + jwt.sign({ id: actor.id }, process.env.SECRET) } : {}),
            ...(body ? { 'Content-Type': 'application/json' } : {}),
        }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(5000),
    });
    const result = await response.json();
    assert.equal(response.status, code, method + ' ' + route + ': ' + JSON.stringify(result));
    return result;
};
const inbox = '/users/me/list-requests';
const makeList = async (user, name, adult_by_owner = false) =>
    (await call(user, '/lists', 201, 'POST', { name, is_shareable: true, adult_by_owner })).listId;
const send = (list, sender, target, status) =>
    call(sender, '/lists/' + list + '/share-requests', status, 'POST', { username: target.username });
const requests = async user => (await call(user, inbox, 200)).requests;
const respond = (user, id, decision, status, fields) =>
    call(user, inbox + '/' + id, status, 'PATCH', { decision, ...fields });

try {
    [owner, recipient, stranger, separate] = await Promise.all(['owner', 'guest', 'stranger', 'separate'].map(username =>
        User.create({ username, email: username + '@example.test', password_hash: 'unused' })));
    await owner.update({ has_pfp: true, pfp_version: 4 });
    await recipient.update({ has_pfp: true, pfp_version: 2 });
    const first = await makeList(owner, 'Birthday');
    const adult = await makeList(owner, 'Private title', true);
    await call(null, inbox, 401);
    await call(owner, '/lists/' + first + '/share', 409, 'POST', { username: recipient.username });
    await send(first, stranger, recipient, 403);
    const sent = await Promise.all([first, adult].map(list => fetch(base + '/lists/' + list + '/share-requests', {
        method: 'POST', headers: { Authorization: 'Bearer ' + jwt.sign({ id: owner.id }, process.env.SECRET),
            'Content-Type': 'application/json' }, body: JSON.stringify({ username: recipient.username }),
    })));
    assert.deepEqual(sent.map(res => res.status).sort(), [202, 202]);
    await send(first, owner, recipient, 409);
    await sequelize.query("update public.list_share_requests set created_at = now() - interval '8 days'");
    const pending = await requests(recipient);
    assert.equal(pending.length, 2);
    const incoming = pending.find(request => request.name === 'Birthday');
    const adultRequest = pending.find(request => request.adult);
    assert.equal(adultRequest.name, null);
    assert.equal(incoming.username, owner.username);
    assert.equal(new URL(incoming.profilePic, base).pathname, `/images/profilePic/${owner.id}.png`);
    assert.equal(new URL(incoming.profilePic, base).searchParams.get('v'), '4');
    assert(!Object.hasOwn(incoming, 'sender_id'));
    assert.deepEqual(await requests(stranger), []);
    await respond(stranger, incoming.id, 'accept', 404);
    await call(recipient, '/lists/' + first, 404);
    await call(recipient, '/lists/' + adult, 404);
    await respond(recipient, incoming.id, 'decline', 200);
    await send(first, owner, recipient, 409);
    assert.deepEqual((await requests(recipient)).map(request => request.id), [adultRequest.id]);

    await call(recipient, inbox, 200, 'PATCH', { enabled: false });
    await send(first, owner, recipient, 403);
    const { token } = await call(owner, '/lists/' + first + '/invites', 201, 'POST');
    await call(recipient, '/invites/accept', 200, 'POST', { token });
    const [shared] = (await call(recipient, '/lists', 200)).lists.shared;
    assert.equal(shared.owner, owner.username);
    assert.equal(new URL(shared.ownerProfilePic, base).searchParams.get('v'), '4');
    const [memberWithPhoto] = (await call(owner, `/lists/${first}/members`, 200)).members;
    assert.equal(memberWithPhoto.username, recipient.username);
    assert.equal(new URL(memberWithPhoto.profilePic, base).searchParams.get('v'), '2');
    await call(recipient, inbox, 200, 'PATCH', { enabled: true });
    await send(adult, owner, recipient, 409);
    assert.deepEqual((await requests(recipient)).map(request => request.id), [adultRequest.id]);
    assert.equal((await respond(recipient, adultRequest.id, 'accept', 200)).listId, adult);
    assert.deepEqual(await requests(recipient), []);
    const [member] = await sequelize.query('select role, adult_ack_version from public.userlists where user_id = $1 and list_id = $2',
        { type: QueryTypes.SELECT, bind: [recipient.id, adult] });
    assert.equal(member.role, 'viewer');
    assert.equal(member.adult_ack_version, null);

    const reportList = await makeList(stranger, 'Request to report');
    await send(reportList, stranger, recipient, 202);
    const [toReport] = await requests(recipient);
    assert.equal(toReport.profilePic, null);
    await respond(separate, toReport.id, 'report', 404, { reason: 'spam' });
    await respond(recipient, toReport.id, 'report', 400, { reason: 'other' });
    await respond(recipient, toReport.id, 'report', 200, { reason: 'spam', details: 'Repeated suspicious requests.' });
    assert.deepEqual(await requests(recipient), []);
    await call(recipient, '/lists/' + reportList, 404);
    const [report] = await sequelize.query('select reported_id, source_list_id, reason from public.user_reports', { type: QueryTypes.SELECT });
    assert.deepEqual(report, { reported_id: stranger.id, source_list_id: reportList, reason: 'spam' });
    const queue = {};
    mountAdminUserReports({
        get: (path, handler) => { queue.get = handler; },
        patch: (path, handler) => { queue.patch = handler; },
    }, { db: sequelize, authorized: handler => handler, readTargetId: Number });
    const reporter = { id: recipient.id, role: 'admin' };
    const reviewer = { id: separate.id, role: 'admin' };
    assert.deepEqual((await queue.get({ query: {} }, reporter)).content.reports, []);
    const [queued] = (await queue.get({ query: {} }, reviewer)).content.reports;
    assert.equal(queued.username, stranger.username);
    assert(!Object.hasOwn(queued, 'reporter_id'));
    const review = { params: { id: queued.id }, body: { decision: 'reviewed' } };
    await assert.rejects(queue.patch(review, reporter), { status: 404 });
    await queue.patch(review, reviewer);
    assert.deepEqual((await queue.get({ query: {} }, reviewer)).content.reports, []);


    const blockList = await makeList(owner, 'Request to block');
    await send(blockList, owner, recipient, 202);
    const anotherBlockList = await makeList(owner, 'Another pending request');
    await send(anotherBlockList, owner, recipient, 202);
    const beforeBlock = await requests(recipient);
    assert.equal(beforeBlock.length, 2);
    const [toBlock] = beforeBlock;
    const invite = await call(owner, '/lists/' + blockList + '/invites', 201, 'POST');
    await respond(recipient, toBlock.id, 'block', 200);
    assert.deepEqual(await requests(recipient), []);
    await send(blockList, owner, recipient, 404);
    await call(recipient, '/invites/accept', 404, 'POST', { token: invite.token });
    assert.equal((await call(recipient, '/lists', 200)).lists.shared.length, 0);
    await call(recipient, '/users/me/blocked/' + owner.id, 200, 'DELETE');
    assert.deepEqual(await requests(recipient), []);
    console.log('List request smoke checks passed: consent, duplicate prevention, cooldown, opt-out, invite link, 18+, report, block, and unblock.');

    const actionList = await makeList(owner, 'Quick actions fixture');
    const expectedCounts = (await call(owner, '/lists?include=gift-counts', 200)).lists.owned;
    assert.equal(expectedCounts.find(row => row.id === actionList).gift_count, 0);
    const { giftId: actionGift } = await call(owner, `/lists/${actionList}/gifts`, 201, 'POST', { name: 'Fixture gift' });
    const stale = await call(owner, `/lists/${actionList}`, 409, 'DELETE', { expectedGiftCount: 0 });
    assert.equal(stale.code, 'LIST_GIFT_COUNT_CHANGED');
    const counted = (await call(owner, '/lists?include=gift-counts', 200)).lists.owned;
    assert.equal(counted.find(row => row.id === actionList).gift_count, 1);
    await call(owner, `/lists/${actionList}`, 400, 'DELETE', { expectedGiftCount: -1 });
    const actionInvite = await call(owner, `/lists/${actionList}/invites`, 201, 'POST');
    await call(separate, '/invites/accept', 200, 'POST', { token: actionInvite.token });
    const [sharedAction] = (await call(separate, '/lists?include=gift-counts', 200)).lists.shared;
    assert.equal(sharedAction.id, actionList);
    assert(!Object.hasOwn(sharedAction, 'gift_count'));
    await call(separate, `/lists/${actionList}`, 404, 'DELETE', { expectedGiftCount: 1 });
    await call(separate, `/gifts/${actionGift}`, 403, 'DELETE');
    await call(separate, `/gifts/${actionGift}/reserve`, 200, 'PATCH');
    await call(separate, `/gifts/${actionGift}/purchase`, 200, 'PATCH', { purchased: true });
    await call(separate, `/gifts/${actionGift}/unreserve`, 200, 'PATCH');
    assert.deepEqual((await call(separate, '/gifts/reservations', 200)).gifts, []);
    await call(separate, `/gifts/${actionGift}/reserve`, 200, 'PATCH');
    await call(separate, `/lists/${actionList}/membership`, 200, 'DELETE');
    assert.deepEqual((await call(separate, '/gifts/reservations', 200)).gifts, []);
    assert.deepEqual((await call(separate, '/lists', 200)).lists.shared, []);
    await call(owner, `/gifts/${actionGift}`, 200, 'DELETE');
    await call(owner, `/lists/${actionList}`, 200, 'DELETE', { expectedGiftCount: 0 });
    await call(owner, `/lists/${actionList}`, 404);
    console.log('Quick action smoke checks passed: actual owned counts, stale guard, role checks, release, leave, and authorized deletes.');
} finally {
    await sequelize.close();
}
