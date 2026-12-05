import assert from 'node:assert/strict';
import test from 'node:test';
import { leaveList, lockSharingPair } from '../api/sharingSafety.js';

const res = { set: (header, value) => assert.deepEqual([header, value], ['Cache-Control', 'private, no-store']) };

test('leave list only archives the caller’s active shared membership and releases only their gifts there', async () => {
    const transaction = {};
    let member = false;
    let releases = 0;
    const db = {
        transaction: fn => fn(transaction),
        async query(sql, options) {
            assert.equal(options.transaction, transaction);
            assert.deepEqual(options.bind, sql.includes('public.gifts') ? [3, 7] : [7, 3]);
            if (sql.includes('public.gifts')) {
                assert.match(sql, /reserved_by_user_id = null, purchased = false/);
                releases++;
                return [];
            }
            assert.match(sql, /role in \('viewer', 'editor'\) and archived_at is null/);
            assert.match(sql, /adult_ack_version = null/);
            if (!member) return [];
            member = false;
            return [{ id: 2 }];
        },
    };

    const req = { user: { id: 7 }, params: { listId: '3' } };
    await assert.rejects(leaveList(req, res, db), { status: 404 });
    assert.equal(releases, 0);
    member = true;
    assert.equal((await leaveList(req, res, db)).status, 200);
    assert.equal(releases, 1);
});

test('a sharing pair takes the same transaction lock in both directions', async () => {
    const transaction = {};
    const db = {
        async query(sql, options) {
            assert.match(sql, /pg_advisory_xact_lock/);
            assert.deepEqual(options.bind, [5, 17]);
            assert.equal(options.transaction, transaction);
        },
    };
    await lockSharingPair(5, 17, transaction, db);
    await lockSharingPair(17, 5, transaction, db);
});
