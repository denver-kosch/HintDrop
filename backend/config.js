import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { getLocalIP } from './start.js';


dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });


export const DB_HOST = process.env.DB_HOST || 'localhost';
export const SERVER_HOST = getLocalIP();
export const SERVER_PORT = process.env.SERVER_PORT || 3000;
export const DB_PORT = process.env.DB_PORT;
export const DB_USER = process.env.DB_USER;
export const DB_PASS = process.env.DB_PASS;
export const SECRET = process.env.SECRET;
export const DB_NAME = process.env.DB_NAME;