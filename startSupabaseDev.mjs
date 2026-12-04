import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

const settings = parseEnv(readFileSync(new URL('.env.supabase.test.local', import.meta.url), 'utf8'));
const ref = settings.SUPABASE_TEST_PROJECT_REF;
const key = settings.SUPABASE_TEST_PUBLISHABLE_KEY;
const db = URL.parse(settings.SUPABASE_TEST_DATABASE_URL ?? '');
if (!ref || !key?.startsWith('sb_publishable_') || !db
    || !/^[a-z0-9]{20}$/.test(ref) || !['postgres:', 'postgresql:'].includes(db.protocol)
    || !db.hostname.endsWith('.pooler.supabase.com') || db.port !== '5432'
    || db.username !== 'postgres.' + ref || db.pathname !== '/postgres' || !db.password
    || !settings.SUPABASE_TEST_CA_FILE) {
    throw new Error('Configure the dev project, Session pooler URI, CA file, and publishable key in .env.supabase.test.local.');
}

const projectUrl = 'https://' + ref + '.supabase.co';
const expoGo = process.argv.includes('--expo-go');
const apiPort = expoGo ? '3318' : '3317';
const phonePort = expoGo ? '8444' : '8443';
const localOnly = process.argv.includes('--local-only');
const args = process.argv.slice(2).filter(arg => !['--local-only', '--expo-go'].includes(arg));
if (expoGo && ['--web', '--api-only', '--local-only', '--localhost', '--tunnel'].some(arg => process.argv.includes(arg))) {
    throw new Error('Run pnpm dev:supabase --expo-go without web or localhost flags.');
}
const root = new URL('.', import.meta.url);
const expoCli = 'node_modules/expo/bin/cli';
// The macOS shell launcher does not pass shutdown signals to Serve.
const macTailscale = '/Applications/Tailscale.app/Contents/MacOS/tailscale';
const tailscale = process.platform === 'darwin' && existsSync(macTailscale) ? macTailscale : 'tailscale';

const tailscaleStatus = args => {
    const result = spawnSync(tailscale, args, { encoding: 'utf8', timeout: 4000 });
    if (result.status !== 0) return null;
    try {
        return JSON.parse(result.stdout);
    } catch {
        return null;
    }
};

const getPhoneUrl = () => {
    if (!expoGo && (!args.includes('--web') || args.includes('--api-only') || localOnly)) return null;
    const info = tailscaleStatus(['status', '--json']);
    const name = info?.Self?.DNSName?.replace(/\.$/, '');
    if (info?.BackendState !== 'Running' || !/^[a-z0-9.-]+\.ts\.net$/i.test(name ?? '')) {
        console.log('Phone preview skipped. Connect Tailscale on the Mac and restart to enable it.');
        return null;
    }

    const config = tailscaleStatus(['serve', 'status', '--json']);
    const configs = config ? [config, ...Object.values(config.Foreground ?? {})] : [];
    const hasPhonePort = entries => Object.keys(entries ?? {}).some(key => key.endsWith(':' + phonePort));
    if (!config || configs.some(entry => entry.TCP?.[phonePort] || hasPhonePort(entry.Web) || hasPhonePort(entry.AllowFunnel))) {
        console.log('Phone preview skipped. Tailscale port ' + phonePort + ' is in use or could not be checked.');
        return null;
    }
    return `https://${name}:${phonePort}/`;
};
const findLanAddress = () => {
    const interfaces = networkInterfaces();
    // Prefer Wi-Fi on the Mac rather than a VPN or virtual adapter.
    const adapters = [interfaces.en0 ?? [], ...Object.entries(interfaces)
        .filter(([name]) => !/^(en0$|utun|tun|tap|tailscale|docker|bridge)/i.test(name))
        .map(([, addresses]) => addresses)];
    return adapters.flat().find(address => address.family === 'IPv4' && !address.internal)?.address;
};
const lanAddress = expoGo ? findLanAddress() : null;
if (expoGo && !lanAddress) throw new Error('Connect the Mac to Wi-Fi before starting the Expo Go preview.');

const phoneUrl = getPhoneUrl();
if (expoGo && !phoneUrl) throw new Error('Expo Go needs a free Tailscale HTTPS port for the dev API.');
const previewTemp = !expoGo && phoneUrl && mkdtempSync(resolve(tmpdir(), 'hintdrop-preview-'));
const previewDir = previewTemp && resolve(previewTemp, 'web');
const jobs = [];
let stopping = false;

const stop = (code = 0) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    for (const child of jobs) {
        if (child.pid && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    }
};

const run = (command, args, cwd, env, onExit = code => stop(code ?? 0)) => {
    const child = spawn(command, args, { cwd, env, stdio: 'inherit' });
    jobs.push(child);
    child.once('error', error => { console.error(error.message); onExit(1); });
    child.once('exit', onExit);
};

process.once('SIGINT', () => stop());
process.once('SIGTERM', () => stop());
if (previewTemp) process.once('exit', () => rmSync(previewTemp, { recursive: true, force: true }));

run(process.execPath, ['backend.js'], new URL('backend/', import.meta.url), {
    ...process.env,
    DB_HOST: db.hostname, DB_PORT: db.port, DB_USER: db.username, DB_NAME: 'postgres',
    DB_PASS: decodeURIComponent(db.password), DB_SSL_CA_FILE: resolve(settings.SUPABASE_TEST_CA_FILE),
    DB_SYNC: 'false', SERVER_HOST: '127.0.0.1', SERVER_PORT: apiPort,
    HINTDROP_IMAGE_ROOT: resolve('.hintdrop-supabase-images'),
    HINTDROP_PHONE_PREVIEW_DIR: previewDir || '',
    HINTDROP_PHONE_API_URL: expoGo ? phoneUrl : '',
    SUPABASE_AUTH_URL: projectUrl, SUPABASE_PUBLISHABLE_KEY: key,
});

const expoEnv = {
    ...process.env,
    EXPO_NO_DOTENV: '1',
    EXPO_PUBLIC_API_URL: '127.0.0.1', EXPO_PUBLIC_SERVERPORT: apiPort,
    EXPO_PUBLIC_HINTDROP_SUPABASE_URL: projectUrl, EXPO_PUBLIC_HINTDROP_SUPABASE_PUBLISHABLE_KEY: key,
    EXPO_PUBLIC_HINTDROP_PHONE_PREVIEW: '0',
    EXPO_PUBLIC_HINTDROP_PHONE_API_URL: expoGo ? phoneUrl : '',
};

if (expoGo) {
    console.log(`Expo Go on Wi-Fi: exp://${lanAddress}:8083 (scan the new QR code). Keep Tailscale connected for the API.`);
    run(tailscale, ['serve', '--https=' + phonePort, 'http://127.0.0.1:' + apiPort], root, process.env, code => {
        if (!stopping) {
            console.error('Tailscale stopped sharing the Expo Go API.');
            stop(code || 1);
        }
    });
    run(process.execPath, [expoCli, 'start', '--go', '--lan', '--port', '8083', ...args], root, {
        ...expoEnv,
        REACT_NATIVE_PACKAGER_HOSTNAME: lanAddress,
        EXPO_PACKAGER_PROXY_URL: '',
    });
} else if (!args.includes('--api-only')) {
    run(process.execPath, [expoCli, 'start', '--localhost', '--port', '8082', ...args], root, expoEnv);
}
if (previewDir) {
    console.log('Building the private phone preview…');
    run(process.execPath, [expoCli, 'export', '--platform', 'web', '--output-dir', previewDir, '--max-workers', '2'], root, {
        ...expoEnv,
        EXPO_PUBLIC_HINTDROP_PHONE_PREVIEW: '1',
    }, code => {
        if (stopping) return;
        if (code !== 0) {
            console.log('Could not build the phone preview. The local web app can still run.');
            return;
        }
        console.log('Phone preview: ' + phoneUrl);
        run(tailscale, ['serve', '--https=' + phonePort, 'http://127.0.0.1:' + apiPort], root, process.env, () => {
            if (!stopping) console.log('Tailscale stopped sharing the phone preview. The local web app is still running.');
        });
    });
}
