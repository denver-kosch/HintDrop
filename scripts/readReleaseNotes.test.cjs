const assert = require('node:assert/strict');
const test = require('node:test');
const { readReleaseNotes } = require('./readReleaseNotes.cjs');

test('only the three most recent versioned sections are included', () => {
    const releases = readReleaseNotes([
        '# Changelog',
        '## Unreleased', '- Do not publish yet',
        '## beta-4.6.3', '- Newest',
        '## beta-4.6.2', '- Next newest',
        '## beta-4.6.1', '- Third', '- Second bullet in that release',
        '## beta-4.6.0', '- Oldest',
    ].join('\r\n'));

    assert.deepEqual(releases, [
        { version: 'beta-4.6.3', changes: ['Newest'] },
        { version: 'beta-4.6.2', changes: ['Next newest'] },
        { version: 'beta-4.6.1', changes: ['Third', 'Second bullet in that release'] },
    ]);
});

test('notes can move from Unreleased into a new release without editing app code', () => {
    const draft = '## Unreleased\n- Pending item\n## beta-4.6.0\n- Existing item';
    assert.equal(readReleaseNotes(draft)[0].version, 'beta-4.6.0');
    const released = draft.replace('- Pending item', '## beta-4.6.1\n- Pending item');
    assert.deepEqual(readReleaseNotes(released)[0], { version: 'beta-4.6.1', changes: ['Pending item'] });
});

test('missing notes, unknown headings, and duplicate versions fail the build', () => {
    assert.throws(() => readReleaseNotes('## Unreleased\n- Pending item'), /versioned release/);
    assert.throws(() => readReleaseNotes('## beta-4.6.0'), /notes for each release/);
    assert.throws(() => readReleaseNotes('## beta-next\n- Bad version'), /Invalid release/);
    assert.throws(() => readReleaseNotes('## beta-4.6.0\n- Item\n## beta-4.6.0\n- Other item'), /Duplicate/);
});
