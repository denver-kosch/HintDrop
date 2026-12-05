import { Op } from "sequelize";
import { ApiError } from "../functions.js";
import { sequelize, User, List, Gift, UserList } from "../models.js";

export const deleteList = async (req) => {
	const { listId } = req.params;
	const id = req.user.id;

	try {
		if (!listId) throw new ApiError(400, "No list id provided");
		
		const user = await User.findByPk(id);
		if (!user) throw new ApiError(404, "User not found with provided id");

		const membership = await UserList.findOne({ where: { user_id: id, list_id: listId, role: "owner", archived_at: null } });
		if (!membership) throw new ApiError(403, "Forbidden: You do not own this list");

		const list = await List.findByPk(listId);
		if (!list) throw new ApiError(404, "List not found with provided id");

		await list.destroy();

		return { status: 200, content: { message: "List deleted successfully" } };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const revokeListAccess = async (req) => {
	const { listId, membershipId } = req.params;
	if (!/^\d+$/.test(listId) || !/^\d+$/.test(membershipId)) {
		throw new ApiError(400, "Invalid list or membership ID");
	}

	const owner = await UserList.findOne({
		where: { list_id: listId, user_id: req.user.id, role: "owner", archived_at: null },
		attributes: ["id"],
	});
	if (!owner) throw new ApiError(404, "List not found or access denied");

	return sequelize.transaction(async transaction => {
		const membership = await UserList.findOne({
			where: { id: membershipId, list_id: listId, role: { [Op.in]: ["viewer", "editor"] }, archived_at: null },
			attributes: ["id", "user_id"], transaction, lock: true,
		});
		if (!membership) throw new ApiError(404, "Sharing access is no longer active");
		await membership.update({ archived_at: new Date() }, { transaction });
		await Gift.update({ reserved_by_user_id: null, purchased: false }, {
			where: { list_id: listId, reserved_by_user_id: membership.user_id },
			transaction, silent: true,
		});
		return { status: 200 };
	});
};

export const deleteGift = async (req) => {
	const { giftId } = req.params;
	const id = req.user.id;

	try {
		const user = await User.findByPk(id);
		if (!user) throw new ApiError(404, "User not found with provided id");

		const gift = await Gift.findByPk(giftId);
		if (!gift) throw new ApiError(404, "Gift not found with provided id");

		const membership = await UserList.findOne({ where: { user_id: id, list_id: gift.list_id, archived_at: null } });
		if (!membership || membership.role === "viewer") throw new ApiError(403, "Forbidden");

		await gift.destroy();

		return { status: 200, content: { message: "Gift deleted successfully" } };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const deleteUser = async (req) => {
	const id = req.user.id;

	try {
		const user = await User.findByPk(id);
		if (!user) throw new ApiError(404, "User not found with provided id");

		await user.destroy();

		return { status: 200, content: { message: "User deleted successfully" } };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};
