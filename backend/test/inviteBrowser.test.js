import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import express from 'express';
import { servePhonePreview } from '../phonePreview.js';
import { makeInviteLink, readInviteLink } from '../../services/inviteLinks.ts';

test('browser invite links are accepted only on the configured origin, with the token in the fragment', t => {
    const origin = 'https://kindwink.denverandkylan.com';
    const previous = process.env.EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN;
    process.env.EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN = origin;
    t.after(() => {
        if (previous === undefined) delete process.env.EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN;
        else process.env.EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN = previous;
    });
    const token = 'a'.repeat(43);
    const link = makeInviteLink(token);

    assert.equal(link, origin + '/invite/#invite=' + token);
    assert.equal(readInviteLink(link), token);
    assert.equal(readInviteLink('https://hintdrop.denverandkylan.com/invite/#invite=' + token), token);
    assert.equal(readInviteLink('https://hintdrop.denverandkylan.com.evil.example/invite/#invite=' + token), null);
    assert.equal(readInviteLink(origin + '/#invite=' + token), token);
    assert.equal(readInviteLink('com.dkosch.hintdrop://invite#invite=' + token), token);
    assert.equal(readInviteLink('https://other.example/invite/#invite=' + token), null);
    assert.equal(readInviteLink(origin + '/wrong/#invite=' + token), null);
    assert.equal(readInviteLink(origin + '/invite/?invite=' + token), null);
});

test('the phone preview serves the join link without exposing the rest of the checkout', async t => {
    const dir = await mkdtemp(join(tmpdir(), 'hintdrop-invite-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const html = '<!doctype html><title>HintDrop</title>';
    await writeFile(join(dir, 'index.html'), html);

    const app = express();
    servePhonePreview(app, dir);
    const server = app.listen(0, '127.0.0.1');
    t.after(() => new Promise(resolve => server.close(resolve)));
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    for (const path of ['/', '/invite', '/invite/', '/admin', '/admin/']) {
        const response = await fetch(origin + path + '#invite=' + 'a'.repeat(43));
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal(await response.text(), html);
    }
    assert.equal((await fetch(origin + '/package.json')).status, 404);
});
