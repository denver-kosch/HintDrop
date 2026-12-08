import { User } from '../models.js';
import { ApiError } from '../functions.js';
import { signupNames } from '../profileNames.js';
import { isSuspended } from '../accountSuspension.js';
import jwt from 'jsonwebtoken';
import { SECRET, USE_SUPABASE_AUTH } from '../config.js';
import { getSupabaseUser, suspendedAccountError } from './supabaseAuth.js';
import { hash, compare } from 'bcrypt';


export const register = async (req) => {
	try {
		const { username, email, password } = req.body;
		if (!username || !password || !email) throw new ApiError(400, 'Username, email, and password required');
		if (username.trim().length < 5) throw new ApiError(400, 'Username must be at least 5 characters');
		const names = signupNames(req.body, true);
		const password_hash = await hash(password, 10);
		const user = await User.create({ username, email, password_hash, ...names });
		const token = jwt.sign({ id: user.id }, SECRET);
		const profile = {
			username: user.username,
			first_name: user.first_name,
			last_name: user.last_name,
			phone_num: user.phone_num,
			email: user.email,
			profilePic: user.profile_pic,
			notifications_enabled: user.notifications_enabled,
		};
		return {status:200, content: {token, profile} };
	} catch (error) {
		throw new ApiError(400, error.message);
	}
};

export const login = async (req) => {
	const { email, password } = req.body;
	if (!email || !password) throw new ApiError(400, 'Email and password required');
	const user = await User.findOne({ where: { email } });
	
	if (user && await compare(password, user.password_hash)) {
		const token = jwt.sign({ id: user.id }, SECRET);
		const profile = {
			username: user.username,
			first_name: user.first_name,
			last_name: user.last_name,
			phone_num: user.phone_num,
			email: user.email,
			profilePic: user.profile_pic,
			notifications_enabled: user.notifications_enabled,
		};

		return {status:200, content: {token, profile} };
	} else throw new ApiError(401, 'Invalid email or password');
};

export const requireAuth = async (req, res, next) => {
	try {
		const token = req.headers.authorization?.split(" ")[1];
		if (!token) throw new ApiError(401, "No token provided");
		
		if (USE_SUPABASE_AUTH) {
			const account = await getSupabaseUser(req);
			const profile = await User.findOne({ where: { auth_user_id: account.id }, attributes: ['id', 'suspended_at', 'suspended_until'] });
			if (!profile) throw new ApiError(403, 'Choose a Kindwink username first');
            if (isSuspended(profile)) throw suspendedAccountError();
			req.user = { id: profile.id };
			req.authAccount = { id: account.id, email: account.email };
			return next();
		}

		const decoded = jwt.verify(token, SECRET);
		const user = await User.count({where: {id: decoded.id}});
		if (!user) throw new ApiError(401, "No user found");
		req.user = decoded;

		next();
	} catch (error) {
		next(error instanceof ApiError && error.status !== 401 ? error : new ApiError(401, "Invalid token"));
	}
};

export const verifyUser = async (req) => {
	/* 
	This is for verifying a user. The method (email, phone number, etc.) is not determined,
	but this function will flip a "verified" boolean on the user model to true once the user has been verified.
	*/
};