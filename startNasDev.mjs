import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { parseEnv } from 'node:util';

const root = new URL('.', import.meta.url);
const settings = parseEnv(readFileSync(new URL('.env.supabase.test.local', root), 'utf8'));
const nas = parseEnv(readFileSync(new URL('.env.nas.local', root), 'utf8'));
const origin = URL.parse(nas.HINTDROP_NAS_API_ORIGIN ?? '');
const ref = settings.SUPABASE_TEST_PROJECT_REF;
const key = settings.SUPABASE_TEST_PUBLISHABLE_KEY;
if (origin?.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('Set HINTDROP_NAS_API_ORIGIN to the private HTTPS origin in .env.nas.local.');
}
if (!/^[a-z0-9]{20}$/.test(ref ?? '') || !key?.startsWith('sb_publishable_')) {
    throw new Error('Set the Dev Supabase project and publishable key in .env.supabase.test.local.');
}

const args = process.argv.slice(2);
const web = args.includes('--web');

const getTailscaleIP = () => {
    const macCli = '/Applications/Tailscale.app/Contents/MacOS/Tailscale';
    const cli = process.platform === 'darwin' && existsSync(macCli) ? macCli : 'tailscale';
    const result = spawnSync(cli, ['ip', '-4'], { encoding: 'utf8', timeout: 3000 });
    const ip = result.status === 0 ? result.stdout.trim() : '';
    const onThisMac = Object.values(networkInterfaces()).flat()
        .some(address => address?.family === 'IPv4' && address.address === ip);
    return onThisMac ? ip : '';
};

const manualHost = args.some(arg => /^(--lan|--localhost|--tunnel|--host(?:=.+)?)$/.test(arg));
const tailscaleIP = !web && !manualHost ? getTailscaleIP() : '';
const mode = [...(web ? [] : ['--go']), ...(manualHost ? [] : [web ? '--localhost' : '--lan'])];
console.log('HintDrop NAS API: ' + origin.origin);
if (tailscaleIP) console.log('Expo Go QR uses Tailscale (' + tailscaleIP + '). Turn on Tailscale on your phone.');
const expo = spawn(process.execPath, ['node_modules/expo/bin/cli', 'start', '--port', '8084', ...mode, ...args], {
    cwd: root, stdio: 'inherit',
    env: {
        ...process.env,
        EXPO_NO_DOTENV: '1',
        EXPO_PACKAGER_PROXY_URL: '',
        REACT_NATIVE_PACKAGER_HOSTNAME: tailscaleIP,
        EXPO_PUBLIC_HINTDROP_API_ORIGIN: origin.origin,
        EXPO_PUBLIC_HINTDROP_SUPABASE_URL: 'https://' + ref + '.supabase.co',
        EXPO_PUBLIC_HINTDROP_SUPABASE_PUBLISHABLE_KEY: key,
        EXPO_PUBLIC_HINTDROP_PHONE_PREVIEW: '0',
        EXPO_PUBLIC_HINTDROP_PHONE_API_URL: '',
        EXPO_PUBLIC_HINTDROP_DEV_LOOPBACK: '0',
    },
});
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => { if (expo.exitCode === null && expo.signalCode === null) expo.kill(signal); });
}
expo.on('error', error => { console.error(error.message); process.exitCode = 1; });
expo.on('exit', code => { process.exitCode = code ?? 0; });
