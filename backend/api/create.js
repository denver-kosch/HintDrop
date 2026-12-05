import { checkAdultList, checkListOpen } from "./adultLists.js";
import { USE_SUPABASE_AUTH } from "../config.js";
import { sharingBlocked } from "./sharingSafety.js";
import { ApiError } from "../functions.js";
import {User, List, UserList, Gift } from "../models.js";
import { sequelize } from "../models.js";
import { mkdir, rm, writeFile } from "fs/promises";
import { giftPhotoDirectory, giftPhotoPath } from "../giftPhotos.js";
import sharp from "sharp";

export const createList = async (req) => {
	const { name, description, is_shareable = false, adult_by_owner = false } = req.body;
	const id = req.user.id;
	
	const transaction = await sequelize.transaction();
	try {
		const user = await User.findByPk(id);
		if (!user) throw new ApiError(404, "User not found");
		if (!name?.trim()) throw new ApiError(400, "List name is required");
		if (typeof adult_by_owner !== "boolean") throw new ApiError(400, "The 18+ flag must be true or false.");
		const shareable = ["true", "1", true, 1].includes(is_shareable);
		const list = await List.create({ 
			name: name.trim(), 
			description: description?.trim() || null, 
			is_shareable: shareable,
            adult_by_owner,
		}, { transaction });
		await UserList.create({ user_id: id, list_id: list.id, role: "owner", last_opened_at: new Date() }, { transaction });

		await transaction.commit();
		return {status: 201, content: {listId: list.id}};
	} catch (error) {
		await transaction.rollback();
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const addToList = async (req) => {
	const { name, description, url, price, quantity, priority } = req.body;
	const { listId } = req.params;
	const id = req.user.id;
	const rawImage = req.file?.buffer || req.body.image;

	try {
		if (!listId) throw new ApiError(400, "No list id provided");
		if (!name?.trim()) throw new ApiError(400, "Gift name is required");

		const userlist = await UserList.findOne({ where: { list_id: listId, user_id: id, archived_at: null }, include: [{ model: List, as: "list" }] });
		if (!userlist) throw new ApiError(404, "List not found or you do not have access");
		if (userlist.role === "viewer") throw new ApiError(403, "Forbidden");
        checkListOpen(userlist.list);
        checkAdultList(userlist.list, userlist);

		const cleanedPrice = (price === "" || price === undefined || price === null) ? null : Number(price);
		if (cleanedPrice !== null && (!Number.isFinite(cleanedPrice) || cleanedPrice < 0 || cleanedPrice > 99999999.99)) throw new ApiError(400, "Invalid price");
		
		const cleanedQuantity = (quantity === "" || quantity === undefined || quantity === null) ? 1 : Number(quantity);
		if (!Number.isInteger(cleanedQuantity) || cleanedQuantity < 1 || cleanedQuantity > 2147483647) throw new ApiError(400, "Quantity must be a positive whole number");
		const cleanedPriority = priority === "" || priority == null ? null : priority;
		if (cleanedPriority !== null && !["low", "medium", "high"].includes(cleanedPriority)) throw new ApiError(400, "Invalid priority");

		let imageBuffer = null;
		if (rawImage) {
			const sourceBuffer = Buffer.isBuffer(rawImage)
				? rawImage
				: Buffer.from(String(rawImage).replace(/^data:image\/\w+;base64,/, ""), "base64");
			imageBuffer = await sharp(sourceBuffer).rotate().png().toBuffer();
		}
		
		// Hold the list's foreign-key lock until the photo has been written.
		const gift = await sequelize.transaction(async transaction => {
			const list = await List.findByPk(listId, { transaction, lock: transaction.LOCK.SHARE });
			if (!list) throw new ApiError(404, "List not found or you do not have access");
			const membership = await UserList.findOne({
				where: { list_id: listId, user_id: id, archived_at: null }, transaction, lock: true,
			});
			if (!membership || membership.role === "viewer") throw new ApiError(403, "Forbidden");
			checkListOpen(list);
			checkAdultList(list, membership);
			const newGift = await Gift.create({
				list_id: listId,
				name: name.trim(),
				description: description?.trim() || null,
				url: url?.trim() || null,
				price: cleanedPrice,
				quantity: cleanedQuantity,
				priority: cleanedPriority,
				has_image: Boolean(imageBuffer),
				image_version: imageBuffer ? 1 : 0
			}, { transaction });

			if (imageBuffer) {
				const path = giftPhotoPath(newGift.id, 1);
				await mkdir(giftPhotoDirectory, { recursive: true });
				try {
					await writeFile(path, imageBuffer);
				} catch (error) {
					await rm(path, { force: true }).catch(() => {});
					throw error;
				}
			}
			return newGift;
		});

		return {status: 201, content: {giftId: gift.id}};
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const shareList = async (req) => {
  const { username, role = "viewer" } = req.body;
  const { listId } = req.params;
  const id = req.user.id;

  try {
    if (!listId) throw new ApiError(400, "No list id provided");
    if (!username?.trim()) throw new ApiError(400, "No username provided");
	if (!["editor", "viewer"].includes(role)) throw new ApiError(400, "Invalid role");


    const targetUser = await User.findOne({ where: { username: username.trim() } });
    if (!targetUser) throw new ApiError(404, "User not found");
    if (targetUser.id === id) throw new ApiError( 400, "You cannot share a list with yourself" );


    return await sequelize.transaction(async transaction => {
      if (USE_SUPABASE_AUTH && await sharingBlocked(id, targetUser.id, transaction)) {
        throw new ApiError(404, "User not found");
      }
      // Keep shares ordered with invite acceptance and account deletion.
      const list = await List.findByPk(listId, { transaction, lock: transaction.LOCK.SHARE });
      const ownerMembership = await UserList.findOne({
        where: { user_id: id, list_id: listId, role: "owner", archived_at: null },
        transaction,
      });
      if (!list || !ownerMembership) throw new ApiError(403, "Forbidden: You do not own this list");
      checkListOpen(list);
      if (!list.is_shareable) throw new ApiError(403, "This list is not shareable");

      const existingMembership = await UserList.findOne({
        where: { user_id: targetUser.id, list_id: listId }, transaction, lock: true,
      });
      if (existingMembership) {
        if (!existingMembership.archived_at) throw new ApiError(409, "User already has access to this list");
        existingMembership.archived_at = null;
        existingMembership.role = role;
        existingMembership.last_opened_at = null;
        existingMembership.adult_ack_version = null;
        await existingMembership.save({ transaction });
        return { status: 200, content: { shared: { username: targetUser.username } } };
      }

      await UserList.create({ user_id: targetUser.id, list_id: listId, role }, { transaction });
      return { status: 201, content: { shared: { username: targetUser.username } } };
    });
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError(500, error.message);
  }
};
