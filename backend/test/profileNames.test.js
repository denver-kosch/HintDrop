import assert from 'node:assert/strict';
import test from 'node:test';
import { nameInitials, signupNames, withNameInitials } from '../profileNames.js';

test('names are trimmed and initials handle accents and single names', () => {
    assert.deepEqual(signupNames({ first_name: '  Jose\u0301  ', last_name: " O’Neill " }),
        { first_name: 'José', last_name: 'O’Neill' });
    assert.equal(nameInitials({ first_name: ' Élodie', last_name: 'DuBois' }), 'ÉD');
    assert.equal(nameInitials({ first_name: 'Sam', last_name: null }), 'S');
    assert.equal(nameInitials({ first_name: '', last_name: null }), null);
});

test('untrusted signup metadata is ignored if invalid, and shared avatars contain only initials', () => {
    assert.throws(() => signupNames({ first_name: 123 }, true), { status: 400 });
    assert.equal(signupNames({ first_name: 'x'.repeat(81) }).first_name, null);
    assert.deepEqual(withNameInitials({ username: 'gift_giver', first_name: 'Grace', last_name: 'Hopper' }),
        { username: 'gift_giver', initials: 'GH' });
});
