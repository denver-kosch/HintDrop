import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { isAbsolute, join, normalize } from 'node:path';

export async function verifyMountedImageStorage(root, readMounts = () => readFile('/proc/self/mountinfo', 'utf8')) {
    if (!root || !isAbsolute(root)) throw new Error('Set HINTDROP_IMAGE_ROOT to the mounted dataset path.');
    const directory = normalize(root).replace(/\/+$/, '');
    const mountInfo = await readMounts();
    const mounted = mountInfo.split('\n').some(line => {
        const path = line.split(' ')[4]?.replace(/\\([0-7]{3})/g, (_, octal) => String.fromCharCode(parseInt(octal, 8)));
        return path === directory;
    });
    if (!mounted) throw new Error('Photo storage is not mounted at ' + directory + '.');

    // Check both upload directories with the same permissions as the server.
    for (const name of ['gifts', 'profilePic']) {
        const path = join(directory, name);
        await mkdir(path, { recursive: true });
        const probe = await mkdtemp(join(path, '.hintdrop-write-'));
        try {
            await writeFile(join(probe, 'test'), 'ok', { flag: 'wx' });
        } finally {
            await rm(probe, { force: true, recursive: true });
        }
    }
}
