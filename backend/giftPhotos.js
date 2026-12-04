import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import './config.js';

const images = process.env.HINTDROP_IMAGE_ROOT
	? pathToFileURL(join(process.env.HINTDROP_IMAGE_ROOT, '/'))
	: new URL('./public/images/', import.meta.url);

export const giftPhotoDirectory = new URL('gifts/', images);
export const profilePhotoDirectory = new URL('profilePic/', images);
export const profilePhotoPath = id => new URL(`${id}.png`, profilePhotoDirectory);

export const giftPhotoPath = (id, version) =>
	new URL(version > 1 ? `${id}-v${version}.png` : `${id}.png`, giftPhotoDirectory);
