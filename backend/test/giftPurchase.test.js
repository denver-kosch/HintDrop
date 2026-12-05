import assert from 'node:assert/strict';
import test from 'node:test';
import { Op } from 'sequelize';
import { Gift, List, UserList, sequelize } from '../models.js';
import { reserveGift, setGiftPurchased, unreserveGift } from '../api/update.js';
import { getGift, getList, getReservedGifts } from '../api/read.js';
import { revokeListAccess } from '../api/delete.js';

test('only the active reserver can see or change purchase status', async t => {
    const owner = 1;
    const shopper = 2;
    const other = 3;
    const record = { id: 1, list_id: 7, name: 'Test gift', price: 12.5, reserved_by_user_id: null, purchased: false };
    const list = { name: 'Birthday', dataValues: { id: 7 }, getGifts: async () => [gift()] };
    const gift = () => ({ ...record, toJSON: () => ({ ...record }), List: list });
    const members = [
        { id: 11, user_id: owner, role: 'owner', archived_at: null },
        { id: 12, user_id: shopper, role: 'viewer', archived_at: null },
        { id: 13, user_id: other, role: 'editor', archived_at: null },
    ];
    const transaction = { LOCK: { SHARE: "SHARE" } };
    const request = (id, purchased) => ({ params: { giftId: '1', listId: '7', membershipId: '12' }, user: { id }, body: { purchased } });
    const res = { set: (name, value) => assert.deepEqual([name, value], ['Cache-Control', 'private, no-store']) };
    let readGiftAfterMembershipLock = false;

    t.mock.method(sequelize, 'transaction', async action => {
        readGiftAfterMembershipLock = false;
        return action(transaction);
    });
    t.mock.method(List, 'findByPk', async id => Number(id) === record.list_id ? list : null);
    t.mock.method(Gift, 'findByPk', async (id, options) => {
        if (options?.lock) assert.ok(readGiftAfterMembershipLock);
        return Number(id) === record.id ? gift() : null;
    });
    t.mock.method(Gift, 'update', async (changes, options) => {
        assert.ok(readGiftAfterMembershipLock);
        assert.equal(options.transaction, transaction);
        assert.equal(options.silent, true);
        Object.assign(record, changes);
        return [1];
    });
    t.mock.method(Gift, 'findAll', async ({ where, attributes, include }) => {
        assert.ok(attributes.includes('purchased'));
        const access = include[0].include[0].where;
        assert.equal(access.archived_at, null);
        assert.deepEqual(access.role[Op.in], ['viewer', 'editor']);
        assert.equal(access.user_id, where.reserved_by_user_id);
        return members.some(member => member.user_id === access.user_id && member.archived_at === null && access.role[Op.in].includes(member.role))
            && record.reserved_by_user_id === access.user_id ? [gift()] : [];
    });

    t.mock.method(UserList, 'findOne', async ({ where, lock }) => {
        const membership = members.find(row => Number(where.list_id) === record.list_id
            && (where.id == null || row.id === Number(where.id))
            && (where.user_id == null || row.user_id === where.user_id)
            && row.archived_at === where.archived_at
            && (where.role == null || row.role === where.role || where.role[Op.in]?.includes(row.role)));
        if (lock && membership) readGiftAfterMembershipLock = true;
        return membership ? { ...membership, list, update: async changed => Object.assign(membership, changed) } : null;
    });

    await assert.rejects(setGiftPurchased(request(shopper, 'true'), res), { status: 400 });
    await assert.rejects(setGiftPurchased(request(shopper, true), res), { status: 409 });
    assert.deepEqual((await reserveGift(request(shopper))).content, { reservation: 'mine', purchased: false });
    assert.deepEqual((await setGiftPurchased(request(shopper, true), res)).content, { purchased: true });
    await assert.rejects(setGiftPurchased(request(owner, false), res), { status: 403 });
    await assert.rejects(setGiftPurchased(request(other, false), res), { status: 409 });
    assert.equal((await getGift(request(shopper), res)).content.gift.purchased, true);
    assert.deepEqual((await reserveGift(request(shopper))).content, { reservation: 'mine', purchased: true });
    assert.equal((await getReservedGifts(request(shopper), res)).content.gifts[0].purchased, true);
    assert.deepEqual((await getReservedGifts(request(other), res)).content.gifts, []);

    for (const id of [owner, other]) {
        const detail = (await getGift(request(id), res)).content.gift;
        const listItem = (await getList(request(id), res)).content.gifts[0];
        for (const row of [detail, listItem]) {
            assert.equal(Object.hasOwn(row, 'purchased'), false);
            assert.equal(Object.hasOwn(row, 'reserved_by_user_id'), false);
            assert.equal(row.reservation, id === owner ? undefined : 'taken');
        }
    }

    assert.deepEqual((await setGiftPurchased(request(shopper, false), res)).content, { purchased: false });
    await setGiftPurchased(request(shopper, true), res);
    await unreserveGift(request(shopper));
    assert.equal(record.purchased, false);
    await reserveGift(request(shopper));
    await setGiftPurchased(request(shopper, true), res);

    await revokeListAccess(request(owner));
    assert.equal(record.purchased, false);
    await assert.rejects(setGiftPurchased(request(shopper, true), res), { status: 403 });
    assert.deepEqual((await getReservedGifts(request(shopper), res)).content.gifts, []);
    assert.deepEqual((await reserveGift(request(other))).content, { reservation: 'mine', purchased: false });

    list.closed_at = new Date();
    assert.equal((await getList(request(owner), res)).content.list.is_closed, true);
    assert.equal((await getGift(request(owner), res)).content.is_closed, true);
    await assert.rejects(getList(request(other), res), { status: 403, code: 'LIST_CLOSED' });
    await assert.rejects(getGift(request(other), res), { status: 403, code: 'LIST_CLOSED' });
    await assert.rejects(setGiftPurchased(request(other, true), res), { status: 403, code: 'LIST_CLOSED' });
    assert.deepEqual((await getReservedGifts(request(other), res)).content.gifts, []);
});
