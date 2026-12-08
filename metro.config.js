const { existsSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { readReleaseNotes } = require('./scripts/readReleaseNotes.cjs');
const { getDefaultConfig } = require('expo/metro-config');

// Generate the app's release notes at bundle time, on web and native.
const changelog = readFileSync(join(__dirname, 'CHANGELOG.md'), 'utf8');
const notesPath = join(__dirname, 'services/releaseNotes.generated.json');
const notes = JSON.stringify(readReleaseNotes(changelog), null, 2) + '\n';
if (!existsSync(notesPath) || readFileSync(notesPath, 'utf8') !== notes) {
    writeFileSync(notesPath, notes);
}

const config = getDefaultConfig(__dirname);
const existing = config.resolver.blockList ?? [];
config.resolver.blockList = [
    ...(Array.isArray(existing) ? existing : [existing]),
    /(?:^|[/\\])\.env(?:\.[^/\\]+)?$/,
    /(?:^|[/\\])(?:hintdrop\.sql|\.hintdrop-supabase-images)(?:[/\\]|$)/,
];

module.exports = config;
