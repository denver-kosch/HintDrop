import { readdir, rm } from 'node:fs/promises';
import { QueryTypes } from 'sequelize';
import { giftPhotoDirectory, profilePhotoDirectory } from './giftPhotos.js';
import { sequelize } from './models.js';

// Disk cannot share a transaction with Postgres. Jobs survive failures and are
// removed only after all corresponding files are gone.
export async function cleanDeletedPhotos(db = sequelize, directories = {
    profile: profilePhotoDirectory, gift: giftPhotoDirectory,
}) {
    const jobs = await db.query('select kind, object_id from public.deleted_photo_jobs order by kind, object_id limit 100',
        { type: QueryTypes.SELECT });
    for (const kind of ['profile', 'gift']) {
        const pending = jobs.filter(job => job.kind === kind);
        if (!pending.length) continue;
        const directory = directories[kind];
        const filenames = await readdir(directory).catch(error => {
            if (error.code === 'ENOENT') return [];
            throw error;
        });
        const filesById = new Map();
        for (const name of filenames) {
            const match = /^([1-9]\d*)(?:-v\d+)?\.png$/.exec(name);
            if (!match) continue;
            const id = Number(match[1]);
            if (!filesById.has(id)) filesById.set(id, []);
            filesById.get(id).push(name);
        }
        for (const { object_id: id } of pending) {
            for (const name of filesById.get(id) ?? []) await rm(new URL(name, directory), { force: true });
            await db.query('delete from public.deleted_photo_jobs where kind = $1 and object_id = $2',
                { bind: [kind, id] });
        }
    }
}
