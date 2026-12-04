export const giftPhotoDirectory = new URL('./public/images/gifts/', import.meta.url);

export const giftPhotoPath = (id, version) =>
	new URL(version > 1 ? `${id}-v${version}.png` : `${id}.png`, giftPhotoDirectory);
