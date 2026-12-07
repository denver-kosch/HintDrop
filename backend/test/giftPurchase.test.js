import assert from 'node:assert/strict';
import test from 'node:test';
import { Gift, List, User, UserList, sequelize } from '../models.js';
import { reserveGift, setGiftPurchased, unreserveGift } from '../api/update.js';
import { getGift, getList, getReservedGifts } from '../api/read.js';
import { revokeListAccess } from '../api/delete.js';

test('shoppers reserve a quantity, and only they can see or change their purchase status', async t => {
    const owner = 1;
    const shopper = 2;
    const other = 3;
    const giftId = 1;
    const listId = 7;
    const record = { id: giftId, list_id: listId, name: 'Test gift', quantity: 4, price: 12.5 };
    const list = { name: 'Birthday', dataValues: { id: listId }, getGifts: async () => [gift] };
    const gift = { ...record, toJSON: () => ({ ...record }) };
    const members = [
        { id: 11, user_id: owner, role: 'owner', archived_at: null },
        { id: 12, user_id: shopper, role: 'viewer', archived_at: null },
        { id: 13, user_id: other, role: 'editor', archived_at: null },
    ];
    const rows = new Map();
    const transaction = { LOCK: { SHARE: 'SHARE', KEY_SHARE: 'KEY SHARE' } };
    const request = (id, body) => ({ params: { giftId: '1', listId: '7', membershipId: '12' }, user: { id }, body });
    const res = { set: (name, value) => assert.deepEqual([name, value], ['Cache-Control', 'private, no-store']) };
    let hasMembershipLock = false;
    let hasGiftLock = false;

    t.mock.method(sequelize, 'transaction', async action => {
        hasMembershipLock = false;
        hasGiftLock = false;
        return action(transaction);
    });
    t.mock.method(User, 'findByPk', async id => ({ id }));
    t.mock.method(List, 'findByPk', async id => Number(id) === listId ? list : null);
    t.mock.method(Gift, 'findByPk', async (id, options) => {
        if (options?.lock) {
            assert.ok(hasMembershipLock);
            hasGiftLock = true;
        }
        return Number(id) === giftId ? gift : null;
    });
    t.mock.method(sequelize, 'query', async (sql, { bind, transaction: active }) => {
        if (sql.includes('gift_id = any')) return [...rows.values()];
        if (sql.includes('join public.gifts')) {
            const row = rows.get(bind[0]);
            return row ? [{ ...row, id: giftId, name: record.name, reservedQuantity: row.quantity }] : [];
        }
        assert.equal(active, transaction);
        if (sql.includes('using public.gifts')) {
            assert.deepEqual(bind, ['7', shopper]);
            rows.delete(shopper);
        } else {
            assert.ok(hasGiftLock);
            const [id, userId, value] = bind;
            assert.equal(id, giftId);
            if (sql.includes('insert into')) rows.set(userId, { gift_id: giftId, user_id: userId, quantity: value, purchased: false });
            else if (sql.includes('set purchased')) rows.get(userId).purchased = value;
            else if (sql.includes('delete from')) rows.delete(userId);
            else assert.fail('Unexpected reservation query');
        }
        return [];
    });
    t.mock.method(UserList, 'findOne', async ({ where, lock }) => {
        const member = members.find(row => Number(where.list_id) === listId
            && (where.id == null || row.id === Number(where.id))
            && (where.user_id == null || row.user_id === where.user_id)
            && row.archived_at === where.archived_at
            && (where.role == null || typeof where.role === 'string' || row.role !== 'owner'));
        if (lock && member) hasMembershipLock = true;
        return member ? { ...member, list, update: async changed => Object.assign(member, changed) } : null;
    });

    await assert.rejects(reserveGift(request(shopper, { quantity: '2' })), { status: 400 });
    await assert.rejects(setGiftPurchased(request(shopper, { purchased: 'true' }), res), { status: 400 });
    await assert.rejects(setGiftPurchased(request(shopper, { purchased: true }), res), { status: 409 });
    await assert.rejects(reserveGift(request(owner, { quantity: 1 })), { status: 403 });

    assert.deepEqual((await reserveGift(request(shopper, { quantity: 2 }))).content,
        { reservation: 'mine', availableQuantity: 2, reservedQuantity: 2, purchased: false });
    await assert.rejects(reserveGift(request(other, { quantity: 3 })), { status: 409 });
    assert.equal((await getGift(request(other), res)).content.gift.availableQuantity, 2);

    assert.equal((await reserveGift(request(other, { quantity: 1 }))).content.availableQuantity, 1);
    assert.equal((await reserveGift(request(shopper, { quantity: 3 }))).content.availableQuantity, 0);
    assert.deepEqual((await setGiftPurchased(request(shopper, { purchased: true }), res)).content, { purchased: true });
    assert.equal((await reserveGift(request(shopper))).content.purchased, true);
    await assert.rejects(reserveGift(request(shopper, { quantity: 2 })), { status: 409 });

    const otherGift = (await getGift(request(other), res)).content.gift;
    assert.equal(otherGift.reservedQuantity, 1);
    assert.equal(otherGift.purchased, false);
    const ownerGift = (await getList(request(owner), res)).content.gifts[0];
    for (const field of ['purchased', 'reservation', 'availableQuantity', 'reservedQuantity', 'reserved_by_user_id']) {
        assert.equal(Object.hasOwn(ownerGift, field), false);
    }
    assert.equal((await getReservedGifts(request(shopper), res)).content.gifts[0].reservedQuantity, 3);
    assert.equal((await getReservedGifts(request(shopper), res)).content.gifts[0].purchased, true);

    await revokeListAccess(request(owner));
    assert.equal(rows.has(shopper), false);
    assert.equal(rows.has(other), true);
    await assert.rejects(setGiftPurchased(request(shopper, { purchased: false }), res), { status: 403 });
    assert.equal((await getGift(request(other), res)).content.gift.availableQuantity, 3);
    assert.equal((await unreserveGift(request(other), res)).content.availableQuantity, 4);

    list.closed_at = new Date();
    assert.equal((await getList(request(owner), res)).content.list.is_closed, true);
    await assert.rejects(getGift(request(other), res), { status: 403, code: 'LIST_CLOSED' });
});
