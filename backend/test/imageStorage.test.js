import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { verifyMountedImageStorage } from '../imageStorage.js';

test('container photo storage requires an exact mounted path and cleans up write checks', async t => {
    const root = await mkdtemp(join(tmpdir(), 'hintdrop storage '));
    t.after(() => rm(root, { recursive: true, force: true }));
    await assert.rejects(verifyMountedImageStorage(root, async () => '11 10 0:12 / / rw - ext4 /dev/example rw'),
        /Photo storage is not mounted/);
    assert.deepEqual(await readdir(root), []);
    const mounted = escape => '12 11 0:13 / ' + escape + ' rw - zfs fixture rw\n';
    await verifyMountedImageStorage(root + '/', async () => mounted(root.replaceAll(' ', '\\040')));
    for (const folder of ['gifts', 'profilePic']) {
        assert.equal((await stat(join(root, folder))).isDirectory(), true);
        assert.deepEqual(await readdir(join(root, folder)), []);
    }
});
