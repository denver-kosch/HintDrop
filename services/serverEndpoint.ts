const localhostWeb = process.env.EXPO_PUBLIC_HINTDROP_DEV_LOOPBACK === '1' && typeof window !== 'undefined'
    && ['127.0.0.1', 'localhost'].includes(window.location?.hostname);
const host = localhostWeb ? '127.0.0.1' : process.env.EXPO_PUBLIC_API_URL || 'localhost';
const port = process.env.EXPO_PUBLIC_SERVERPORT || 3000;
const ENDPOINT = process.env.EXPO_PUBLIC_HINTDROP_PHONE_PREVIEW === '1' && typeof window !== 'undefined'
    ? window.location.origin + '/'
    : process.env.EXPO_PUBLIC_HINTDROP_API_ORIGIN || process.env.EXPO_PUBLIC_HINTDROP_PHONE_API_URL || `http://${host}:${port}/`;

export const profilePhotoUrl = (path: string) => new URL(path, ENDPOINT).href;

export default ENDPOINT;
export { port, host };
