import bcrypt from "bcrypt";
import { sequelize, User, List, Gift, UserList } from "../models.js";
import { checkAdultList, checkListOpen, setAdultFlag } from "./adultLists.js";
import { ApiError } from "../functions.js";
import sharp from "sharp";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { giftPhotoDirectory, giftPhotoPath, profilePhotoDirectory, profilePhotoPath } from "../giftPhotos.js";
import { Op } from "sequelize";
import { USE_SUPABASE_AUTH } from "../config.js";

const ALLOWED_UPDATED_USER_FIELDS = ["username", "email", "first_name", "last_name", "phone_num", "notifications_enabled"];

const parseBoolean = (value) => {
	if ([true, "true", 1, "1"].includes(value)) return true;
	if ([false, "false", 0, "0"].includes(value)) return false;
	throw new ApiError(400, "Invalid isShareable value");
};

export const updateUser = async (req) => {
	const keys = Object.keys(req.body);
	const id = req.user.id;
	
	try {
		if (!keys.length) throw new ApiError(400, "No fields to update");
		if (USE_SUPABASE_AUTH && keys.includes("email")) throw new ApiError(400, "Change your email through Supabase Auth");
		const invalidKeys = keys.filter(key => !ALLOWED_UPDATED_USER_FIELDS.includes(key));
		if (invalidKeys.length) throw new ApiError(400, `Invalid fields: ${invalidKeys.join(", ")}`);

		const user = await User.findByPk(id);
		if (!user) throw new ApiError(404, "User not found");

		for (const key of keys) {
			const value = req.body[key];

			if (key === "notifications_enabled") {
				user.notifications_enabled = parseBoolean(value);
				continue;
			}

			if (typeof value !== "string") throw new ApiError(400, `${key} must be a string`);
			const trimmed = value.trim();

			if (!trimmed) {
				if (["username", "email"].includes(key)) throw new ApiError(400, `${key} cannot be empty`);
				else user[key] = null;
			} 
			else user[key] = trimmed;
		}

		await user.save();

		const newUserContent = {};

		for (const key of keys) newUserContent[key] = user[key];
		

		return {status: 200, content: { user: newUserContent  } };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const updateList = async (req) => {
    const { name, description, isShareable, adult_by_owner } = req.body;
    const { listId } = req.params;

    if (!/^\d+$/.test(listId ?? '')) throw new ApiError(400, "Invalid list ID");
    return sequelize.transaction(async transaction => {
        const list = await List.findByPk(listId, { transaction, lock: true });
        const membership = await UserList.findOne({
            where: { user_id: req.user.id, list_id: listId, role: "owner", archived_at: null },
            transaction,
        });
        if (!list || !membership) throw new ApiError(404, "List not found or you do not have permission to edit this list");
        checkListOpen(list);

        if (name !== undefined) {
            if (typeof name !== "string" || !name.trim()) throw new ApiError(400, "Name cannot be empty");
            const trimmed = name.trim();
            if (trimmed.length > 255) throw new ApiError(400, "Name cannot exceed 255 characters");
            list.name = trimmed;
        }
        if (description !== undefined) {
            if (description !== null && typeof description !== "string") throw new ApiError(400, "Description must be text");
            list.description = description?.trim() || null;
        }
        if (isShareable != null) list.is_shareable = parseBoolean(isShareable);
        if (adult_by_owner !== undefined) setAdultFlag(list, "adult_by_owner", adult_by_owner);

        await list.save({ transaction });
        return { status: 200 };
    });
};

export const setListPin = async (req) => {
	const { listId } = req.params;
	const { pinned } = req.body;
	if (!/^\d+$/.test(listId) || typeof pinned !== "boolean") throw new ApiError(400, "Invalid pin request");

    return sequelize.transaction(async transaction => {
        const list = await List.findByPk(listId, { transaction, lock: transaction.LOCK.SHARE });
        const membership = await UserList.findOne({
            where: { list_id: listId, user_id: req.user.id, archived_at: null }, transaction, lock: true,
        });
        if (!list || !membership) throw new ApiError(404, "List not found or access denied");
        checkListOpen(list);
        const pinnedAt = pinned ? new Date() : null;
        await membership.update({ pinned_at: pinnedAt }, { transaction });
        return { status: 200, content: { pinned_at: pinnedAt } };
    });
};

const readGiftDetails = req => {
	if (!req.is("multipart/form-data")) return req.body ?? {};
	if (!req.file) throw new ApiError(400, "No gift photo provided");
	try {
		const details = JSON.parse(req.body.details ?? "{}");
		if (!details || typeof details !== "object" || Array.isArray(details)) throw new Error();
		return details;
	} catch {
		throw new ApiError(400, "Invalid gift details");
	}
};

const saveGiftPhoto = async (gift, file, transaction) => {
	let photo;
	try {
		photo = await sharp(file.buffer, { limitInputPixels: 40_000_000 })
			.rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).png().toBuffer();
	} catch {
		throw new ApiError(400, "Could not read this image. Try a JPG or PNG.");
	}

	const version = Math.max(gift.image_version, 1) + 1;
	const newPhoto = giftPhotoPath(gift.id, version);
	await mkdir(giftPhotoDirectory, { recursive: true });
	try {
		await writeFile(newPhoto, photo);
		gift.has_image = true;
		gift.image_version = version;
		await gift.save({ transaction });
	} catch (error) {
		await rm(newPhoto, { force: true }).catch(() => {});
		throw error;
	}
};

export const updateGift = async req => {
	const { name, description, url, price, quantity, priority } = readGiftDetails(req);
	const { giftId } = req.params;
	const id = req.user.id;
	let previousPhoto;

	try {
		await sequelize.transaction(async transaction => {
            const original = await Gift.findByPk(giftId, { attributes: ["list_id"], transaction });
            if (!original) throw new ApiError(404, "Gift not found");
            const list = await List.findByPk(original.list_id, { transaction, lock: transaction.LOCK.SHARE });
            if (!list) throw new ApiError(404, "Gift not found");
            const access = await UserList.findOne({
                where: { list_id: list.id, user_id: id, role: { [Op.in]: ["owner", "editor"] }, archived_at: null },
                transaction, lock: true,
            });
            if (!access) throw new ApiError(403, "Not permitted to update gift");
            checkAdultList(list, access);

            const gift = await Gift.findByPk(giftId, { transaction, lock: true });
            if (!gift) throw new ApiError(404, "Gift not found");

			if (name !== undefined) {
				if (typeof name !== "string" || !name.trim() || name.trim().length > 255) throw new ApiError(400, "Enter a gift name up to 255 characters");
				gift.name = name.trim();
			}
			if (description !== undefined) {
				if (description !== null && typeof description !== "string") throw new ApiError(400, "Invalid notes");
				gift.description = description?.trim() || null;
			}
			if (url !== undefined) {
				if (url !== null && typeof url !== "string") throw new ApiError(400, "Invalid product link");
				const link = url?.trim();
				if (link) {
					const parsed = URL.parse(link);
					if (!parsed || !["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || link.length > 2048) {
						throw new ApiError(400, "Invalid product link");
					}
				}
				gift.url = link || null;
			}
			if (price !== undefined) {
				const amount = price === null ? null : Number(price);
				if (price !== null && (typeof price !== "number" && typeof price !== "string" || !String(price).trim() || !Number.isFinite(amount) || amount < 0 || amount > 99999999.99)) {
					throw new ApiError(400, "Invalid price");
				}
				gift.price = amount;
			}
			if (quantity !== undefined) {
				if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2147483647) throw new ApiError(400, "Invalid quantity");
				gift.quantity = quantity;
			}
			if (priority !== undefined) {
				if (priority !== null && !["low", "medium", "high"].includes(priority)) throw new ApiError(400, "Invalid priority");
				gift.priority = priority;
			}

			if (req.file) {
				if (gift.has_image) previousPhoto = giftPhotoPath(gift.id, gift.image_version);
				await saveGiftPhoto(gift, req.file, transaction);
			} else {
				await gift.save({ transaction });
			}
		});
		if (previousPhoto) await rm(previousPhoto, { force: true }).catch(() => console.warn("Previous gift photo could not be removed"));
		return { status: 200 };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, "Could not save the gift");
	}
};

export const updateProfilePic = async (req) => {
	const id = req.user.id;

	try {
		if (!req.file?.buffer) throw new ApiError(400, "No image provided");
		const imageBuffer = req.file.buffer;
		const photo = await sharp(imageBuffer).rotate().trim().resize(200, 200).composite([{input: Buffer.from(`<svg width="200" height="200" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><circle cx="100" cy="100" r="100" fill="white"/></svg>`), blend: 'dest-in'}]).png().toBuffer();
		await sequelize.transaction(async transaction => {
			// Account deletion locks this row before queuing the photo for removal.
			const user = await User.findByPk(id, { transaction, lock: true });
			if (!user) throw new ApiError(404, "User not found");

			await mkdir(profilePhotoDirectory, { recursive: true });
			await writeFile(profilePhotoPath(id), photo);

			user.has_pfp = true;
			user.pfp_version++;
			await user.save({ transaction });
		});
		return { status: 200 };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const updateUserPassword = async (req) => {
	const { currentPassword, newPassword } = req.body;
	const id = req.user.id;
	
	try {
		const user = await User.findByPk(id, { attributes: ['password_hash']});
		if (!user) throw new ApiError(404, "User not found");

		const isMatch = await bcrypt.compare(currentPassword, user.password_hash);
		if (!isMatch) throw new ApiError(403, "Current password is incorrect");

		user.password_hash = await bcrypt.hash(newPassword, 10);
		await user.save();

		return { status: 200 };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

const withReservationAccess = (req, action) => {
	const { giftId } = req.params;
	const { id } = req.user;
	if (!/^\d+$/.test(giftId)) throw new ApiError(404, "Gift not found");

	return sequelize.transaction(async transaction => {
		const record = await Gift.findByPk(giftId, { attributes: ["list_id"], transaction });
		if (!record) throw new ApiError(404, "Gift not found");
        const list = await List.findByPk(record.list_id, { transaction, lock: transaction.LOCK.SHARE });
        if (!list) throw new ApiError(404, "Gift not found");
        // Revocation locks the membership before updating gifts, too.
		const access = await UserList.findOne({
			where: { list_id: record.list_id, user_id: id, role: { [Op.in]: ["viewer", "editor"] }, archived_at: null },
			attributes: ["id", "role", "adult_ack_version"], transaction, lock: { level: "UPDATE", of: UserList },
		});
		if (!access) throw new ApiError(403, "Not permitted to reserve gifts on this list");
        checkAdultList(list, access);

		const gift = await Gift.findByPk(giftId, {
			attributes: ["id", "reserved_by_user_id", "purchased"], transaction, lock: true,
		});
		if (!gift) throw new ApiError(404, "Gift not found");
		const mine = gift.reserved_by_user_id != null && Number(gift.reserved_by_user_id) === Number(id);
		return action(gift, mine, transaction);
	});
};

const setReservation = (req, reserve) => withReservationAccess(req, async (gift, mine, transaction) => {
	if (reserve && mine) return { status: 200, content: { reservation: "mine", purchased: gift.purchased } };
	if (reserve && gift.reserved_by_user_id != null) throw new ApiError(409, "Someone else already reserved this gift.");
	if (!reserve && !mine) throw new ApiError(409, "This gift is no longer reserved by you.");

	await Gift.update({ reserved_by_user_id: reserve ? req.user.id : null, purchased: false }, {
		where: { id: gift.id }, transaction, silent: true,
	});
	return { status: 200, content: reserve ? { reservation: "mine", purchased: false } : { reservation: "available" } };
});

export const reserveGift = req => setReservation(req, true);
export const unreserveGift = req => setReservation(req, false);

export const setGiftPurchased = async (req, res) => {
	const purchased = req.body?.purchased;
	if (typeof purchased !== "boolean") throw new ApiError(400, "Choose whether the gift was purchased");
	res.set("Cache-Control", "private, no-store");
	return withReservationAccess(req, async (gift, mine, transaction) => {
		if (!mine) throw new ApiError(409, "Only the person who reserved this gift can mark it purchased.");
		await Gift.update({ purchased }, { where: { id: gift.id }, transaction, silent: true });
		return { status: 200, content: { purchased } };
	});
};
