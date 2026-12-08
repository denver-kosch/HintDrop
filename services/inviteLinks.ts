const inviteScheme = 'com.dkosch.hintdrop://invite';
const legacyInviteOrigin = 'https://hintdrop.denverandkylan.com';
export const invitePath = '/invite/';
export const isInvitePath = (path: string) => path === invitePath || path === '/invite';
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export const isInviteToken = (value: string | null): value is string => Boolean(value && tokenPattern.test(value));
export const openInAppInviteLink = (token: string) => inviteScheme + '#invite=' + token;

export const configuredInviteOrigin = () => {
    const value = process.env.EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN;
    if (!value) return '';
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password ? url.origin : '';
    } catch {
        return '';
    }
};

const webInviteOrigin = () => typeof window !== 'undefined' && /^https?:$/.test(window.location?.protocol ?? '')
    ? window.location.origin
    : '';

export const makeInviteLink = (token: string) => {
    const origin = configuredInviteOrigin() || webInviteOrigin();
    return origin ? origin + invitePath + '#invite=' + token : openInAppInviteLink(token);
};

export const readInviteLink = (value: string) => {
    try {
        const link = new URL(value.trim());
        if (link.username || link.password || link.search) return null;
        const native = link.protocol === 'com.dkosch.hintdrop:' && link.hostname === 'invite'
            && !link.port && ['', '/'].includes(link.pathname);
        const allowedOrigins = [webInviteOrigin(), configuredInviteOrigin(), legacyInviteOrigin].filter(Boolean);
        if (!native && (!allowedOrigins.includes(link.origin) || (link.pathname !== '/' && !isInvitePath(link.pathname)))) return null;
        const match = /^#invite=([A-Za-z0-9_-]{43})$/.exec(link.hash);
        return match?.[1] ?? null;
    } catch {
        return null;
    }
};
