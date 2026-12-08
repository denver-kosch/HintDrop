// CHANGELOG.md uses one heading per release and one bullet per change.
function readReleaseNotes(markdown) {
    const releases = [];
    let release;
    for (const line of markdown.split(/\r?\n/)) {
        if (line.startsWith('## ')) {
            const version = line.slice(3).trim();
            release = undefined;
            if (version === 'Unreleased') continue;
            if (!/^beta-\d+\.\d+\.\d+$/.test(version)) {
                throw new Error('Invalid release heading in CHANGELOG.md: ' + version);
            }
            if (releases.some(item => item.version === version)) {
                throw new Error('Duplicate release in CHANGELOG.md: ' + version);
            }
            release = { version, changes: [] };
            releases.push(release);
        } else if (release && line.startsWith('- ') && line.slice(2).trim()) {
            release.changes.push(line.slice(2).trim());
        }
    }
    if (!releases.length || releases.some(item => !item.changes.length)) {
        throw new Error('CHANGELOG.md needs at least one versioned release, with notes for each release.');
    }
    return releases.slice(0, 3);
}

module.exports = { readReleaseNotes };
