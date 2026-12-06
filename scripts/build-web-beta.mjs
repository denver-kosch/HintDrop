import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const root = new URL('../', import.meta.url);
const settings = parseEnv(readFileSync(new URL('.env.supabase.test.local', root), 'utf8'));
const ref = settings.SUPABASE_TEST_PROJECT_REF;
const key = settings.SUPABASE_TEST_PUBLISHABLE_KEY;
if (!/^[a-z0-9]{20}$/.test(ref ?? '') || !key?.startsWith('sb_publishable_')) {
    throw new Error('Set the Supabase project ref and publishable key in .env.supabase.test.local.');
}

const apiOrigin = 'https://hintdrop-api.denverandkylan.com';
const result = spawnSync(process.execPath, [
    'node_modules/expo/bin/cli', 'export', '--platform', 'web',
    '--output-dir', 'dist',
], {
    cwd: root, stdio: 'inherit',
    env: {
        ...process.env,
        EXPO_NO_DOTENV: '1',
        EXPO_PUBLIC_HINTDROP_WEB_BETA: '1',
        EXPO_PUBLIC_HINTDROP_API_ORIGIN: apiOrigin,
        EXPO_PUBLIC_HINTDROP_SUPABASE_URL: 'https://' + ref + '.supabase.co',
        EXPO_PUBLIC_HINTDROP_SUPABASE_PUBLISHABLE_KEY: key,
        EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN: 'https://hintdrop.denverandkylan.com',
        EXPO_PUBLIC_HINTDROP_PHONE_PREVIEW: '0',
        EXPO_PUBLIC_HINTDROP_PHONE_API_URL: '',
        EXPO_PUBLIC_HINTDROP_DEV_LOOPBACK: '0',
    },
});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);

const dist = new URL('dist/', root);
cpSync(new URL('deploy/cloudflare/web/', root), dist, { recursive: true });
const index = new URL('index.html', dist);
const head = `<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/icons/hintdrop-192.png">
<meta name="theme-color" content="#101014">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<style>
  @media (display-mode: standalone) {
    html, body { background-color: #101014; }
    /* Keep the clock and battery legible even when the app uses its light theme. */
    body::after {
      content: '';
      position: fixed;
      inset: 0 0 auto;
      height: env(safe-area-inset-top, 0px);
      background: #101014;
      pointer-events: none;
      z-index: 9999;
    }
  }
</style>
<meta name="robots" content="noindex,nofollow">
`;
const markup = readFileSync(index, 'utf8');
const viewport = /(<meta name="viewport" content=")([^"]+)(")/;
if (!markup.includes('</head>') || !viewport.test(markup)) {
    throw new Error('Expo output is missing its HTML head or viewport tag.');
}
const fullScreenMarkup = markup.replace(viewport, (tag, before, value, after) =>
    value.includes('viewport-fit=') ? tag : before + value + ', viewport-fit=cover' + after);
writeFileSync(index, fullScreenMarkup.replace('</head>', head + '</head>'));

// The notice stays readable without signing in or loading the app.
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const notice = readFileSync(new URL('docs/beta-privacy-notice.md', root), 'utf8').trim();
const content = notice.split(/\n\n+/).map(block => {
    const copy = escape(block.replaceAll('\n', ' ')).replace(
        /\[([\w.+-]+@[\w.-]+)\]\(mailto:\1\)/g, '<a href="mailto:$1">$1</a>');
    if (copy.startsWith('# ')) return '<h1>' + copy.slice(2) + '</h1>';
    if (copy.startsWith('## ')) return '<h2>' + copy.slice(3) + '</h2>';
    return '<p>' + copy + '</p>';
}).join('\n');
mkdirSync(new URL('privacy/', dist), { recursive: true });
writeFileSync(new URL('privacy/index.html', dist), `<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>HintDrop beta privacy notice</title>
<style>
  body { margin: 0; background: #101018; color: #f8f6ff; font: 1rem/1.65 system-ui, sans-serif; }
  main { max-width: 42rem; margin: auto; padding: 2rem 1.25rem 3rem; }
  h1, h2 { line-height: 1.2; } a { color: #77d6ee; }
</style>
<main><a href="/">Back to HintDrop</a>
${content}
</main></html>
`);
