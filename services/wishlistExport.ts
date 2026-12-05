type ExportList = {
    name?: string;
    description?: string | null;
    is_adult?: boolean;
    adult_by_owner?: boolean;
    adult_by_staff?: boolean;
};

type ExportGift = {
    name?: string;
    description?: string | null;
    price?: number | string | null;
    quantity?: number;
    url?: string | null;
};

const line = (value?: string | null) => (value ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .replace(/\s+/gu, ' ').trim();

const priceFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
export const isAdultExport = (list: ExportList) => Boolean(list.is_adult || list.adult_by_owner || list.adult_by_staff);

const productUrl = (value?: string | null) => {
    const text = value?.trim();
    if (!text || text.length > 2048 || /[\s\\\u0000-\u001f\u007f]/u.test(text) || !/^https?:\/\//i.test(text)) return;
    try {
        const url = new URL(text);
        if (url.hostname && !url.username && !url.password) return url.href;
    } catch {
        return undefined;
    }
};

export function formatWishlistExport(list: ExportList, gifts: ExportGift[], includeNotes = false) {
    const title = line(list.name) || 'Wishlist';
    const sections = [isAdultExport(list) ? '18+ wishlist · Adults only\n' + title : title];
    const description = includeNotes ? line(list.description) : '';
    if (description) sections.push(description);

    const items = gifts.map((gift, index) => {
        const name = line(gift.name) || 'Untitled gift';
        const price = gift.price == null || String(gift.price).trim() === '' ? NaN : Number(gift.price);
        const details: string[] = [];
        if (Number.isFinite(price) && price >= 0) details.push(priceFormat.format(price));
        if (Number.isSafeInteger(gift.quantity) && Number(gift.quantity) > 1) details.push('Qty ' + gift.quantity);
        const item = [`${index + 1}. ${name}${details.length ? ' (' + details.join(' · ') + ')' : ''}`];
        const note = includeNotes ? line(gift.description) : '';
        if (note) item.push(note);
        const url = productUrl(gift.url);
        if (url) item.push(url);
        return item.join('\n');
    });
    sections.push(...(items.length ? items : ['No gifts on this wishlist yet.']));
    return sections.join('\n\n');
}
