import assert from 'node:assert/strict';
import test from 'node:test';
import { formatWishlistExport, isAdultExport } from '../../services/wishlistExport.ts';

test('cross-platform export renders an ordinary text list with purchasable gift details', () => {
    const text = formatWishlistExport({ name: 'Birthday wishlist', description: 'List note' }, [
        {
            name: ' Travel mug\n in blue ', price: '18.50', quantity: 2, url: 'https://store.example/mug?color=blue',
            description: 'Gift note', reservation: 'mine', reserved_by_user_id: 777, purchased: true,
            image_url: 'https://hintdrop.invalid/private.png',
        },
        { name: 'Socks', price: null, quantity: 1 },
    ]);
    assert.equal(text, 'Birthday wishlist\n\n1. Travel mug in blue ($18.50 · Qty 2)\nhttps://store.example/mug?color=blue\n\n2. Socks');
});

test('list and gift descriptions are included only when selected', () => {
    const list = { name: 'Wishlist', description: 'List note' };
    const gifts = [{ name: 'Gifts', description: 'Choose a green one' }];
    assert.doesNotMatch(formatWishlistExport(list, gifts), /note|green/);
    assert.match(formatWishlistExport(list, gifts, true), /List note[\s\S]*Choose a green one/);
});

test('either 18+ flag labels the export, and unsafe or credential-bearing links are omitted', () => {
    for (const field of ['is_adult', 'adult_by_owner', 'adult_by_staff']) {
        const list = { name: 'Test', [field]: true };
        assert.equal(isAdultExport(list), true);
        assert.match(formatWishlistExport(list, []), /^18\+ wishlist · Adults only\n/);
    }
    const gifts = [
        { name: 'Bad link', url: 'javascript:alert(1)' },
        { name: 'Credentials', url: 'https://user:password@store.example/a' },
        { name: 'Bad price', price: -10 },
        { name: '\u202e', url: 'file:///tmp/private' },
    ];
    const text = formatWishlistExport({}, gifts);
    assert.doesNotMatch(text, /javascript|password|file:|\$|\u202e/);
    assert.match(text, /4\. Untitled gift/);
});
