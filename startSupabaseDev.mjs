import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir, networkInterfaces } from 'node:os';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { isIPv4 } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';

const expoGo = process.argv.includes('--expo-go');
const apiPort = expoGo ? '3318' : '3317';
const phonePort = expoGo ? '8444' : '8443';
const metroPort = '8083';
const webPort = '8082';
const localOnly = process.argv.includes('--local-only');
const args = process.argv.slice(2).filter(arg => !['--local-only', '--expo-go'].includes(arg));
if (expoGo && ['--web', '--api-only', '--localhost', '--tunnel'].some(arg => process.argv.includes(arg))) {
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

const getLocalIP = () => {
    for (const addresses of Object.values(networkInterfaces())) {
        const address = addresses.find(({ family, internal }) => family === 'IPv4' && !internal);
        if (address) return address.address;
    }
    return '127.0.0.1';
};

const wantsPhonePreview = !localOnly && (expoGo || (args.includes('--web') && !args.includes('--api-only')));
const tailscaleInfo = wantsPhonePreview ? tailscaleStatus(['status', '--json']) : null;
const tailscaleConnected = tailscaleInfo?.BackendState === 'Running';

const getPhonePreview = info => {
    const name = info?.Self?.DNSName?.replace(/\.$/, '');
    if (info?.BackendState !== 'Running' || !/^[a-z0-9.-]+\.ts\.net$/i.test(name ?? '')) {
        console.log('Phone preview skipped. Connect Tailscale on the Mac and restart to enable it.');
        return null;
    }

    const config = tailscaleStatus(['serve', 'status', '--json']);
    const configs = config ? [config, ...Object.values(config.Foreground ?? {})] : [];
    const ports = expoGo ? [metroPort, phonePort] : [phonePort];
    const portTaken = (entry, port) => entry.TCP?.[port] || [entry.Web, entry.AllowFunnel]
        .some(routes => Object.keys(routes ?? {}).some(key => key.endsWith(':' + port)));
    if (!config || configs.some(entry => ports.some(port => portTaken(entry, port)))) {
        console.log('Phone preview skipped. Tailscale port ' + ports.join(' or ') + ' is in use or could not be checked.');
        return null;
    }

    const ip = info.TailscaleIPs?.find(isIPv4);
    if (expoGo && !ip) return null;
    return { url: `https://${name}:${phonePort}/`, ip };
};
const jobs = [];
let stopping = false;

const stop = (code = 0) => {
    if (stopping) return;
    stopping = true;
    process.exitCode = code;
    const running = child => child.pid && child.exitCode === null && child.signalCode === null;
    for (const child of jobs) {
        if (running(child)) child.kill('SIGTERM');
    }
    setTimeout(() => {
        for (const child of jobs) {
            if (running(child)) child.kill('SIGKILL');
        }
    }, 3000).unref();
};

const run = (command, args, cwd, env, onExit = code => stop(code ?? 0)) => {
    const child = spawn(command, args, { cwd, env, stdio: 'inherit' });
    jobs.push(child);
    child.once('error', error => { console.error(error.message); onExit(1); });
    child.once('exit', onExit);
};

process.once('SIGINT', () => stop());
process.once('SIGTERM', () => stop());

const metroIsReady = async url => {
    try {
        const response = await fetch(url + '/status', { signal: AbortSignal.timeout(800) });
        return response.ok && (await response.text()).trim() === 'packager-status:running';
    } catch {
        return false;
    }
};

const openWhenReady = async url => {
    for (let attempt = 0; attempt < 90 && !stopping; attempt++) {
        if (await metroIsReady(url)) {
            const app = process.env.BROWSER?.trim();
            const browser = app && app.toLowerCase() !== 'open' ? ['-a', app] : [];
            if (!stopping) run('open', [...browser, url], root, process.env, () => {});
            return;
        }
        await wait(500, undefined, { ref: false });
    }
};

const startSupabaseDev = async () => {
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

    const phonePreview = wantsPhonePreview ? getPhonePreview(tailscaleInfo) : null;
    const phoneUrl = phonePreview?.url;
    const localIP = getLocalIP();
    const apiHost = expoGo ? '127.0.0.1' : localIP;
    const devLoopback = !expoGo && apiHost !== '127.0.0.1';
    if (expoGo && !phonePreview) throw new Error('Expo Go needs Tailscale connected and ports 8083 and 8444 available.');
    const previewTemp = !expoGo && phoneUrl && mkdtempSync(resolve(tmpdir(), 'hintdrop-preview-'));
    const previewDir = previewTemp && resolve(previewTemp, 'web');
    if (previewTemp) process.once('exit', () => rmSync(previewTemp, { recursive: true, force: true }));

    run(process.execPath, ['backend.js'], new URL('backend/', import.meta.url), {
        ...process.env,
        DB_HOST: db.hostname, DB_PORT: db.port, DB_USER: db.username, DB_NAME: 'postgres',
        DB_PASS: decodeURIComponent(db.password), DB_SSL_CA_FILE: resolve(settings.SUPABASE_TEST_CA_FILE),
        DB_SYNC: 'false', SERVER_HOST: apiHost, SERVER_PORT: apiPort,
        HINTDROP_IMAGE_ROOT: resolve('.hintdrop-supabase-images'),
        HINTDROP_PHONE_PREVIEW_DIR: previewDir || '',
        HINTDROP_DEV_LOOPBACK: devLoopback ? '1' : '0',
        HINTDROP_PHONE_API_URL: expoGo ? phoneUrl : '',
        SUPABASE_AUTH_URL: projectUrl, SUPABASE_PUBLISHABLE_KEY: key,
        SUPABASE_ACCOUNT_DELETE_KEY: !expoGo ? settings.SUPABASE_ACCOUNT_DELETE_KEY || '' : '',
        HINTDROP_SUPERADMIN_AUTH_ID: !expoGo ? settings.HINTDROP_SUPERADMIN_AUTH_ID || '' : '',
        HINTDROP_SELF_DELETION: !expoGo && settings.HINTDROP_SELF_DELETION === 'true' ? 'true' : 'false',
    });

    const expoEnv = {
        ...process.env,
        EXPO_NO_DOTENV: '1',
        EXPO_PUBLIC_API_URL: localIP, EXPO_PUBLIC_SERVERPORT: apiPort,
        EXPO_PUBLIC_HINTDROP_DEV_LOOPBACK: devLoopback ? '1' : '0',
        EXPO_PUBLIC_HINTDROP_SUPABASE_URL: projectUrl, EXPO_PUBLIC_HINTDROP_SUPABASE_PUBLISHABLE_KEY: key,
        EXPO_PUBLIC_HINTDROP_PHONE_PREVIEW: '0',
        EXPO_PUBLIC_HINTDROP_PHONE_API_URL: expoGo ? phoneUrl : '',
        // The web launcher serves the invitation page; Expo Go can also paste the link.
        EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN: process.env.EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN
            || (phoneUrl ? 'https://' + new URL(phoneUrl).hostname + ':8443' : ''),
    };

    if (expoGo) {
        const metroAddress = phonePreview.ip + ':' + metroPort;
        const shareExpoGo = (portFlag, target) => {
            run(tailscale, ['serve', portFlag, target], root, process.env, code => {
                if (!stopping) {
                    console.error('Tailscale stopped sharing the Expo Go preview.');
                    stop(code || 1);
                }
            });
        };
        shareExpoGo('--tcp=' + metroPort, 'tcp://127.0.0.1:' + metroPort);
        // Serve edits use one shared config; wait for Metro's route before adding HTTPS.
        let metroShared = false;
        for (let attempt = 0; attempt < 20 && !stopping; attempt++) {
            await wait(200);
            const config = tailscaleStatus(['serve', 'status', '--json']);
            metroShared = Object.values(config?.Foreground ?? {}).some(entry => entry.TCP?.[metroPort]);
            if (metroShared) break;
        }
        if (!metroShared || stopping) {
            console.error('Could not share the Expo Go Metro port over Tailscale.');
            stop(1);
            process.exitCode = 1;
        } else {
            shareExpoGo('--https=' + phonePort, 'http://127.0.0.1:' + apiPort);
            run(process.execPath, [expoCli, 'start', '--go', '--localhost', '--port', metroPort, ...args], root, {
                ...expoEnv,
                EXPO_PACKAGER_PROXY_URL: 'http://' + metroAddress,
                EXPO_NO_QR_CODE: '1',
            });

            const { default: qr } = await import('qrcode-terminal');
            console.log('Expo Go over Tailscale: exp://' + metroAddress);
            qr.generate('exp://' + metroAddress, { small: true });
        }
    } else if (!args.includes('--api-only')) {
        const explicitHost = args.some(arg => ['--lan', '--localhost', '--tunnel', '--host'].includes(arg) || arg.startsWith('--host='));
        const hostIndex = args.indexOf('--host');
        const lanMode = !explicitHost || args.includes('--lan') || args.includes('--host=lan') || (hostIndex >= 0 && args[hostIndex + 1] === 'lan');
        const lanURL = 'http://' + localIP + ':' + webPort;
        let openLanWeb = false;
        if (lanMode) {
            expoEnv.REACT_NATIVE_PACKAGER_HOSTNAME = localIP;
            expoEnv.EXPO_PACKAGER_PROXY_URL = '';
            console.log('Expo LAN: ' + lanURL);
            // Expo opens localhost for desktop even in LAN mode. Open the LAN URL instead.
            openLanWeb = process.platform === 'darwin' && process.stdin.isTTY && args.includes('--web')
                && (process.env.BROWSER ?? '').trim().toLowerCase() !== 'none' && !await metroIsReady(lanURL);
            if (openLanWeb) expoEnv.BROWSER = 'none';
        }
        run(process.execPath, [expoCli, 'start', '--port', webPort, ...(!explicitHost ? ['--lan'] : []), ...args], root, expoEnv);
        if (openLanWeb) void openWhenReady(lanURL);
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
};

if (expoGo && (localOnly || !tailscaleConnected)) {
    console.log(localOnly
        ? 'Local-only mode: starting the standard Expo Go setup (pnpm all).'
        : 'Tailscale is off or unavailable. Starting the standard Expo Go setup (pnpm all).');
    console.log('Scan the Wi-Fi QR code and sign in with your local HintDrop account.');
    run('pnpm', ['all'], root, process.env);
} else {
    await startSupabaseDev();
}
