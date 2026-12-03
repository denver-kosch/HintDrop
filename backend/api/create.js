import { ApiError } from "../functions.js";
import {User, List, UserList, Gift } from "../models.js";
import { sequelize } from "../models.js";
import { mkdir, writeFile } from "fs/promises";
import { join } from "path";
import sharp from "sharp";

export const createList = async (req) => {
	const { name, description, is_shareable = false } = req.body;
	const id = req.user.id;
	
	const transaction = await sequelize.transaction();
	try {
		const user = await User.findByPk(id);
		if (!user) throw new ApiError(404, "User not found");
		if (!name?.trim()) throw new ApiError(400, "List name is required");
		const shareable = ["true", "1", true, 1].includes(is_shareable);
		const list = await List.create({ 
			name: name.trim(), 
			description: description?.trim() || null, 
			is_shareable: shareable, 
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

		const userlist = await UserList.findOne({ where: { list_id: listId, user_id: id, archived_at: null }});
		if (!userlist) throw new ApiError(404, "List not found or you do not have access");
		if (userlist.role === "viewer") throw new ApiError(403, "Forbidden");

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
		
		const gift = await Gift.create({
			list_id: listId,
			name: name.trim(),
			description: description?.trim() || null,
			url: url?.trim() || null,
			price: cleanedPrice,
			quantity: cleanedQuantity,
			priority: cleanedPriority,
			has_image: Boolean(imageBuffer),
			image_version: imageBuffer ? 1 : 0
		});

		if (imageBuffer) {
			const imageDirectory = join(process.cwd(), "public", "images", "gifts");
			await mkdir(imageDirectory, { recursive: true });
			await writeFile(join(imageDirectory, `${gift.id}.png`), imageBuffer);
		}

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


    const ownerMembership = await UserList.findOne({
      where: { user_id: id, list_id: listId, role: "owner", archived_at: null },
      include: [{ model: List, as: "list" }],
    });
    if (!ownerMembership) throw new ApiError( 403, "Forbidden: You do not own this list" );
    if (!ownerMembership.list.is_shareable) throw new ApiError( 403, "This list is not shareable");


    const existingMembership = await UserList.findOne({ where: { user_id: targetUser.id, list_id: listId },});
    if (existingMembership) {
		if (existingMembership.archived_at) {
			existingMembership.archived_at = null;
			existingMembership.role = role;
			existingMembership.last_opened_at = null;
			await existingMembership.save();
			return { status: 200, content: { shared: { username: targetUser.username } }};
		} else throw new ApiError(409, "User already has access to this list");
	}

    await UserList.create({ user_id: targetUser.id, list_id: listId, role });

    return { status: 201, content: { shared: { username: targetUser.username } }};
  } catch (error) {
    throw error instanceof ApiError ? error : new ApiError(500, error.message);
  }
};
