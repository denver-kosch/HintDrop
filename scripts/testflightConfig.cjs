function publicOrigin(value, name) {
    let url;
    try { url = new URL(value); } catch { throw new Error(name + ' must be a public HTTPS origin.'); }
    const host = url.hostname.toLowerCase();
    const publicHost = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(host)
        && !/\.(?:ts\.net|local|localhost|internal|lan|test|invalid|home|onion)$/.test(host);
    if (url.protocol !== 'https:' || !publicHost || url.port || url.username || url.password
        || url.pathname !== '/' || url.search || url.hash) {
        throw new Error(name + ' must be a public HTTPS origin, not a Tailscale, LAN, or localhost address.');
    }
    return url.origin;
}

function testflightConfig(env) {
    const api = publicOrigin(env.EXPO_PUBLIC_HINTDROP_API_ORIGIN, 'EXPO_PUBLIC_HINTDROP_API_ORIGIN');
    const invite = publicOrigin(env.EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN, 'EXPO_PUBLIC_HINTDROP_INVITE_ORIGIN');
    if (api === invite) throw new Error('Use separate origins for the public API and the HTTPS invitation page.');
    const auth = publicOrigin(env.EXPO_PUBLIC_HINTDROP_SUPABASE_URL, 'EXPO_PUBLIC_HINTDROP_SUPABASE_URL');
    if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(auth)
        || !env.EXPO_PUBLIC_HINTDROP_SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_')) {
        throw new Error('TestFlight needs a Supabase project URL and its publishable key. Never embed a secret key.');
    }
    if (env.EXPO_PUBLIC_HINTDROP_EMAIL_ONLY !== '1') {
        throw new Error('The first TestFlight profile uses email/password only. Check EXPO_PUBLIC_HINTDROP_EMAIL_ONLY.');
    }
    if (env.EXPO_PUBLIC_HINTDROP_PHONE_PREVIEW === '1' || env.EXPO_PUBLIC_HINTDROP_PHONE_API_URL) {
        throw new Error('Remove local phone-preview settings from the TestFlight environment.');
    }
    return { api, invite };
}

module.exports = { testflightConfig };
