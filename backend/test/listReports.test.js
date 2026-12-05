import assert from 'node:assert/strict';
import test from 'node:test';
import { reportList } from '../api/listReports.js';

test('reporting requires an active recipient and does not overwrite a pending report', async () => {
    const req = { params: { listId: '7' }, user: { id: 12 }, body: { reason: 'unsafe', details: ' Short note. ', reporter_user_id: 99 } };
    const res = { set: (field, value) => assert.deepEqual([field, value], ['Cache-Control', 'private, no-store']) };
    let member = false;
    let pending = false;
    let closedAt;
    let inserted = 0;
    const transaction = {};
    const db = {
        transaction(fn) { return fn(transaction); },
        async query(sql, options) {
            assert.equal(options.transaction, transaction);
            if (sql.includes('from public.users')) return [{ id: 12 }];
            if (sql.includes('from public.lists')) return [{ id: 7, closed_at: closedAt }];
            if (sql.includes('from public.userlists')) {
                assert.match(sql, /role in \('viewer', 'editor'\) and archived_at is null/);
                assert.deepEqual(options.bind, [12, 7]);
                return member ? [{ id: 44 }] : [];
            }
            if (sql.includes('insert into public.list_reports')) {
                assert.deepEqual(options.bind, [7, 12, 'unsafe', 'Short note.']);
                assert.match(sql, /where reviewed_at is null do nothing/);
                if (pending) return [];
                pending = true;
                inserted++;
                return [{ id: 8 }];
            }
            assert.fail('Unexpected database query.');
        },
    };

    await assert.rejects(reportList({ ...req, body: { reason: 'invalid' } }, res, db), { status: 400 });
    await assert.rejects(reportList({ ...req, body: { reason: 'other', details: ' ' } }, res, db), { status: 400 });
    await assert.rejects(reportList(req, res, db), { status: 404 });
    assert.equal(inserted, 0);
    member = true;
    assert.deepEqual(await reportList(req, res, db), { status: 201, content: { alreadyReported: false } });
    assert.deepEqual(await reportList(req, res, db), { status: 200, content: { alreadyReported: true } });
    assert.equal(inserted, 1);
    closedAt = new Date();
    await assert.rejects(reportList(req, res, db), { status: 403, code: 'LIST_CLOSED' });
    assert.equal(inserted, 1);
});
