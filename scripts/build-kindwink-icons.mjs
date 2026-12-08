import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const sharp = require('sharp');
const path = name => fileURLToPath(new URL('../' + name, import.meta.url));
const mark = await readFile(path('assets/images/kindwink-tag.svg'));
// Transparent mark for the Android adaptive foreground and the splash screen.
await sharp(mark, { density: 144 }).png().toFile(path('assets/images/kindwink-adaptive.png'));
await sharp(mark).extract({ left: 92, top: 84, width: 328, height: 328 })
    .resize(512).png().toFile(path('assets/images/kindwink-mark.png'));

const tile = Buffer.from(mark.toString()
    .replace('<g transform=', '<rect width="512" height="512" fill="#151834"/><g transform="translate(-51.2 -51.2) scale(1.2)"><g transform=')
    .replace('</svg>', '</g></svg>'));
await Promise.all([
    [1024, 'assets/images/kindwink-icon.png'],
    [192, 'deploy/cloudflare/web/icons/kindwink-192.png'],
    [512, 'deploy/cloudflare/web/icons/kindwink-512.png'],
].map(([size, name]) => sharp(tile, { density: 144 }).resize(size).png().toFile(path(name))));
