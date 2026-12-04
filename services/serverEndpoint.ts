const host = process.env.EXPO_PUBLIC_API_URL || 'localhost';
const port = process.env.EXPO_PUBLIC_SERVERPORT || 3000;
const ENDPOINT = process.env.EXPO_PUBLIC_HINTDROP_PHONE_PREVIEW === '1' && typeof window !== 'undefined'
    ? window.location.origin + '/'
    : process.env.EXPO_PUBLIC_HINTDROP_PHONE_API_URL || `http://${host}:${port}/`;

export const profilePhotoUrl = (path: string) => new URL(path, ENDPOINT).href;

export default ENDPOINT;
export { port, host };
