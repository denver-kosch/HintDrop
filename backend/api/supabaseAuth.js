import { UniqueConstraintError } from 'sequelize';
import { User } from '../models.js';
import { SUPABASE_AUTH_URL, SUPABASE_PUBLISHABLE_KEY } from '../config.js';
import { ApiError } from '../functions.js';
import { signupNames } from '../profileNames.js';
import { isSuspended } from '../accountSuspension.js';

const profileFields = ['username', 'email', 'first_name', 'last_name', 'phone_num', 'notifications_enabled'];
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;

export const getSupabaseUser = async req => {
	const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
	if (!token || token.length > 8192) throw new ApiError(401, 'Invalid token');
	let response;
	try {
		response = await fetch(SUPABASE_AUTH_URL + '/auth/v1/user', {
			headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + token },
			signal: AbortSignal.timeout(5000),
			redirect: 'error',
		});
	} catch {
		throw new ApiError(503, 'Sign-in service is temporarily unavailable');
	}
	if (response.status === 401 || response.status === 403) throw new ApiError(401, 'Invalid token');
	if (!response.ok) throw new ApiError(503, 'Sign-in service is temporarily unavailable');

	const user = await response.json();
	if (!uuid.test(user.id ?? '') || user.role !== 'authenticated' || typeof user.email !== 'string'
		|| !user.email_confirmed_at || user.is_anonymous) throw new ApiError(401, 'Use a confirmed email account');
	return user;
};

export const suspendedAccountError = () => new ApiError(403, 'Your Kindwink account is suspended.', 'ACCOUNT_SUSPENDED');

const findProfile = async id => {
    const profile = await User.findOne({ where: { auth_user_id: id }, attributes: [...profileFields, 'suspended_at', 'suspended_until'] });
    if (!profile) return null;
    if (isSuspended(profile)) throw suspendedAccountError();
    return Object.fromEntries(profileFields.map(field => [field, profile[field]]));
};

export const readSupabaseProfile = async (req, res) => {
	res.set('Cache-Control', 'private, no-store');
	const account = await getSupabaseUser(req);
	const profile = await findProfile(account.id);
	return { status: 200, content: { profile } };
};

export const createSupabaseProfile = async (req, res) => {
	res.set('Cache-Control', 'private, no-store');
	const account = await getSupabaseUser(req);
	const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
	if (!/^[a-z0-9_]{5,32}$/.test(username)) {
		throw new ApiError(400, 'Use 5 to 32 letters, numbers, or underscores.');
	}

	const existing = await findProfile(account.id);
	if (existing) return { status: 200, content: { profile: existing } };

	try {
		await User.create({ username, email: account.email.toLowerCase(), auth_user_id: account.id,
			password_hash: null, verified: true, ...signupNames(account.user_metadata?.hintdrop_signup) });
	} catch (error) {
		if (!(error instanceof UniqueConstraintError)) throw error;
		const profile = await findProfile(account.id);
		if (profile) return { status: 200, content: { profile } };
		if (error.fields?.email) throw new ApiError(409, 'A Kindwink profile already uses this email. No accounts were linked.');
		throw new ApiError(409, 'That username is taken.');
	}
	return { status: 201, content: { profile: await findProfile(account.id) } };
};
