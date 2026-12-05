import { ApiError, asyncHandler } from '../functions.js';
import { sequelize } from '../models.js';
import { SUPABASE_AUTH_URL, SUPABASE_PUBLISHABLE_KEY } from '../config.js';
import { checkDeletionTarget, createAuthDeletion, deleteLinkedAccount } from './accountDeletion.js';

async function authRequest(path, body) {
    try {
        return await fetch(SUPABASE_AUTH_URL + '/auth/v1/' + path, {
            method: 'POST',
            headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(8000),
            redirect: 'error',
        });
    } catch {
        throw new ApiError(503, 'Email verification is temporarily unavailable.');
    }
}

export function mountSelfDeletionRoutes(app, {
    requireAuth, enabled, superadminId, deleteKey, db = sequelize,
    requestAuth = authRequest, deleteAuthUser = createAuthDeletion(deleteKey), cleanupPhotos,
}) {
    const rootId = superadminId?.toLowerCase();
    const available = enabled && deleteAuthUser && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(rootId ?? '');

    const protect = handler => asyncHandler(async (req, res) => {
        res.set('Cache-Control', 'private, no-store');
        if (!available) throw new ApiError(503, 'Self-service deletion is not enabled on this server.');
        const account = req.authAccount;
        const id = req.user.id;
        const target = await checkDeletionTarget(db, { id, rootId, authUserId: account.id });
        return handler(req, { account, id, target });
    });

    app.get('/users/me/deletion', requireAuth, asyncHandler(async (req, res) => {
        res.set('Cache-Control', 'private, no-store');
        if (available) {
            try {
                await checkDeletionTarget(db, { id: req.user.id, rootId, authUserId: req.authAccount.id });
                return { status: 200, content: { available: true } };
            } catch (error) {
                if (error.status !== 404 && error.status !== 409) throw error;
            }
        }
        return { status: 200, content: { available: false } };
    }));

    app.post('/users/me/deletion-code', requireAuth, protect(async (_req, { account }) => {
        const response = await requestAuth('otp', { email: account.email, create_user: false });
        if (response.status === 429) throw new ApiError(429, 'Wait a minute before requesting another code.');
        if (!response.ok) throw new ApiError(503, 'Could not send the verification code. Try again later.');
        return { status: 200 };
    }));

    app.delete('/users/me', requireAuth, protect(async (req, { account, id, target }) => {
        const { username, code } = req.body ?? {};
        if (username !== target.username) throw new ApiError(400, 'Type your full username to confirm.');
        if (typeof code !== 'string' || !/^\d{6,10}$/.test(code)) throw new ApiError(400, 'Enter the code from your email.');

        const response = await requestAuth('verify', { email: account.email, token: code, type: 'email' });
        if (response.status === 429) throw new ApiError(429, 'Too many attempts. Wait a few minutes and try again.');
        if (response.status >= 500) throw new ApiError(503, 'Email verification is temporarily unavailable.');
        if (!response.ok || (await response.json()).user?.id !== account.id) {
            throw new ApiError(400, 'That code is invalid or has expired.');
        }

        await deleteLinkedAccount({ db, deleteAuthUser, cleanupPhotos, id, actorId: id, rootId, username, authUserId: account.id });
        return { status: 200 };
    }));
}
