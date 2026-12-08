type ReleaseNote = { version: string; changes: string[] };

// Metro generates this file from CHANGELOG.md, with at least one released entry.
export const releaseNotes = require('./releaseNotes.generated.json') as [ReleaseNote, ...ReleaseNote[]];
export const currentVersion = releaseNotes[0].version;
