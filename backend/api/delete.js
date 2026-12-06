import { Op } from "sequelize";
import { checkAdultList, checkListOpen } from "./adultLists.js";
import { ApiError } from "../functions.js";
import { sequelize, User, List, Gift, UserList } from "../models.js";

export const deleteList = async (req) => {
	const { listId } = req.params;
	const id = req.user.id;

	try {
		if (!listId) throw new ApiError(400, "No list id provided");
        const expectedCount = req.body?.expectedGiftCount;
        if (expectedCount !== undefined && (!Number.isSafeInteger(expectedCount) || expectedCount < 0)) {
            throw new ApiError(400, "Invalid gift count.");
        }
		
		const user = await User.findByPk(id);
		if (!user) throw new ApiError(404, "User not found with provided id");

        return await sequelize.transaction(async transaction => {
            const list = await List.findByPk(listId, { transaction, lock: true });
            const membership = await UserList.findOne({
                where: { user_id: id, list_id: listId, role: "owner", archived_at: null }, transaction,
            });
            if (!list || !membership) throw new ApiError(404, "List not found or access denied");
            checkListOpen(list);
            // Gift creation and deletion both take a lock on this list.
            if (expectedCount !== undefined && await Gift.count({ where: { list_id: listId }, transaction }) !== expectedCount) {
                throw new ApiError(409, "The number of gifts changed. Close this menu and try again.", "LIST_GIFT_COUNT_CHANGED");
            }
            await list.destroy({ transaction });
            return { status: 200, content: { message: "List deleted successfully" } };
        });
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
		await membership.update({ archived_at: new Date(), adult_ack_version: null }, { transaction });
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

        return await sequelize.transaction(async transaction => {
            const original = await Gift.findByPk(giftId, { attributes: ["list_id"], transaction });
            if (!original) throw new ApiError(404, "Gift not found");
            const list = await List.findByPk(original.list_id, { transaction, lock: transaction.LOCK.SHARE });
            if (!list) throw new ApiError(404, "Gift not found");
            const membership = await UserList.findOne({
                where: { user_id: id, list_id: list.id, archived_at: null }, transaction, lock: true,
            });
            if (!membership || membership.role === "viewer") throw new ApiError(403, "Forbidden");
            if (!list.closed_at || membership.role !== "owner") checkAdultList(list, membership);

            const gift = await Gift.findByPk(giftId, { transaction, lock: true });
            if (!gift) throw new ApiError(404, "Gift not found");
            await gift.destroy({ transaction });
            return { status: 200, content: { message: "Gift deleted successfully" } };
        });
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
