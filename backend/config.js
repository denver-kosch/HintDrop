import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { getLocalIP } from './start.js';


dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });


export const DB_HOST = process.env.DB_HOST || 'localhost';
export const SERVER_HOST = process.env.SERVER_HOST || getLocalIP();
export const SERVER_PORT = process.env.SERVER_PORT || 3000;
export const DB_PORT = process.env.DB_PORT;
export const DB_USER = process.env.DB_USER;
export const DB_PASS = process.env.DB_PASS;
export const SECRET = process.env.SECRET;
export const DB_NAME = process.env.DB_NAME;
export const DB_SSL_CA_FILE = process.env.DB_SSL_CA_FILE;
export const DB_SYNC = process.env.DB_SYNC !== 'false';
export const SUPABASE_AUTH_URL = process.env.SUPABASE_AUTH_URL;
export const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
export const USE_SUPABASE_AUTH = Boolean(SUPABASE_AUTH_URL || SUPABASE_PUBLISHABLE_KEY);
if (USE_SUPABASE_AUTH && (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(SUPABASE_AUTH_URL ?? '')
	|| !SUPABASE_PUBLISHABLE_KEY?.startsWith('sb_publishable_'))) {
	throw new Error('Supabase Auth needs a project URL and publishable key.');
}