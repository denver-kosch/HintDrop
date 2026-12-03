export const MAX_PRODUCT_LINK_LENGTH = 2048;

export const normalizeProductLink = (value: string): string | undefined => {
    const input = value.trim();
    if (!input || input.length > MAX_PRODUCT_LINK_LENGTH || /[\s\\\u0000-\u001f\u007f]/u.test(input)) return;
    const hasProtocol = /^[a-z][a-z\d+.-]*:/i.test(input);
    if (hasProtocol && !/^https?:\/\//i.test(input)) return;
    const candidate = hasProtocol ? input : `https://${input}`;

    try {
        const parsed = new URL(candidate);
        if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || (!hasProtocol && !parsed.hostname.includes('.'))
            || parsed.username || parsed.password || parsed.href.length > MAX_PRODUCT_LINK_LENGTH) return;
        return parsed.href;
    } catch {
        return undefined;
    }
};
