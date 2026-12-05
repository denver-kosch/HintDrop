import { fromByteArray } from 'base64-js';
import { Platform } from 'react-native';

export const prepareAuthPkce = async () => {
    if (Platform.OS !== 'web') {
        const Crypto = await import('expo-crypto');
        // Supabase uses Web Crypto for PKCE. Use Expo's native random values and SHA-256.
        if (!globalThis.crypto?.getRandomValues) {
            Object.defineProperty(globalThis, 'crypto', {
                configurable: true,
                value: { getRandomValues: Crypto.getRandomValues },
            });
        }
        if (!globalThis.crypto.subtle) {
            Object.defineProperty(globalThis.crypto, 'subtle', {
                configurable: true,
                value: {
                    digest(algorithm: string, data: BufferSource) {
                        if (algorithm !== 'SHA-256') throw new Error('Unsupported digest algorithm.');
                        return Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data);
                    },
                },
            });
        }
        globalThis.btoa ??= text => fromByteArray(Uint8Array.from(text, char => char.charCodeAt(0)));
    }

    if (!globalThis.crypto?.getRandomValues || !globalThis.crypto?.subtle || typeof TextEncoder === 'undefined') {
        throw new Error('This sign-in method requires a secure connection. Use localhost or HTTPS.');
    }
};
