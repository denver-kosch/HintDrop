import { User, List, UserList, Gift } from "../models.js";
import { ApiError, makeBackendUrl } from "../functions.js";
import { Op, fn, col } from "sequelize";
import { readFile } from "node:fs/promises";
import { giftPhotoPath } from "../giftPhotos.js";

const flattenMembership = (membership) => {
	const { members, is_shareable, ...listData } = membership.list.toJSON();
	return {
		...listData,
		membership: {
			role: membership.role,
			last_opened_at: membership.last_opened_at,
			pinned_at: membership.pinned_at,
			archived_at: membership.archived_at,
		},
		owner: members?.[0]?.username ?? null
	};
};

const SAFE_USER_FIELDS = [ "id", "username", "first_name", "last_name", "email", "phone_num", "verified", "admin", "created_at", "updated_at", "notifications_enabled", "has_pfp", "pfp_version" ];

export const getLists = async (req) => {
	const id = req.user.id;

	try {

		const lists = {owned: [], shared: []};

		const memberships = await UserList.findAll({
			where: { user_id: id, archived_at: null },
			include: [
				{
					model: List,
					as: "list",
					include: [
						{
							model: User,
							as: "members",
							attributes: ["id", "username"],
							through: {
								attributes: ["role"],
								where: {
									role: "owner",
									archived_at: null,
								},
							},
							required: false,
						},
					],
				},
			],
			order: [
				["pinned_at", "DESC"],
				["last_opened_at", "DESC"],
				[{ model: List, as: "list" }, "updated_at", "DESC"],
			],
		});

		const flatMemberships = memberships.map(flattenMembership);
		if (req.query?.include === "home" && flatMemberships.length) {
			const summaries = await Gift.findAll({
				attributes: ["list_id", [fn("COUNT", col("id")), "gift_count"], [fn("MAX", col("created_at")), "last_gift_added_at"]],
				where: { list_id: { [Op.in]: flatMemberships.map(list => list.id) } },
				group: ["list_id"],
				raw: true,
			});
			const byList = new Map(summaries.map(summary => [Number(summary.list_id), summary]));
			for (const list of flatMemberships) {
				const summary = byList.get(Number(list.id));
				list.gift_count = Number(summary?.gift_count ?? 0);
				list.last_gift_added_at = summary?.last_gift_added_at ?? null;
			}
		}

		flatMemberships.forEach(membership => {
			if (membership.membership.role === "owner") lists.owned.push(membership);
			else lists.shared.push(membership);
		});
		return { status: 200, content: { lists } };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

const giftForMember = (model, role, viewerId) => {
	const { list_id, reserved_by_user_id, purchased, updated_at, ...gift } = model.toJSON();
	if (role !== "owner") {
		gift.reservation = reserved_by_user_id == null ? "available"
			: Number(reserved_by_user_id) === Number(viewerId) ? "mine" : "taken";
		if (gift.reservation === "mine") gift.purchased = purchased;
	}
	return gift;
};

export const getList = async (req, res) => {
	const { listId } = req.params;
	const id = req.user.id;

	try {
		const membership = await UserList.findOne({ 
			where: { user_id: id, list_id: listId, archived_at: null }, 
			include: [{ model: List, as: "list" }],
		});

		if (!membership) throw new ApiError(404, "List not found or access denied");
		
		await membership.update({ last_opened_at: new Date() });
		
		const gifts = await membership.list.getGifts({ order: [["created_at", "DESC"]] });
		res.set("Cache-Control", "private, no-store");

		return { status: 200, content: { list: {...membership.list.dataValues, role: membership.role, pinned_at: membership.pinned_at}, gifts: gifts.map(gift => giftForMember(gift, membership.role, id)) } };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const getListMembers = async (req) => {
	const { listId } = req.params;
	if (!/^\d+$/.test(listId)) throw new ApiError(400, "Invalid list ID");

	const owner = await UserList.findOne({
		where: { list_id: listId, user_id: req.user.id, role: "owner", archived_at: null },
		attributes: ["id"],
	});
	if (!owner) throw new ApiError(404, "List not found or access denied");

	const user = { model: User, as: "user" };
	const memberships = await UserList.findAll({
		where: { list_id: listId, role: { [Op.in]: ["viewer", "editor"] }, archived_at: null },
		attributes: ["id", "role"],
		include: [{ ...user, attributes: ["username"], required: true }],
		order: [[user, "username", "ASC"]],
	});
	return { status: 200, content: { members: memberships.map(m => ({
		id: m.id, username: m.user.username, role: m.role,
	})) } };
};

export const getProfileInfo = async (req) => {
	const id = req.user.id;
	
	try {
		//get user info, as well as the number of owned lists and shared lists
		const requestedFields = req.query.fields?.split(",").filter(Boolean);
		if (requestedFields && requestedFields.some(field => !SAFE_USER_FIELDS.includes(field))) throw new ApiError(400, "Invalid fields requested");
		const user = await User.findByPk(id, { attributes: requestedFields?.length ? requestedFields : SAFE_USER_FIELDS });
		if (!user) throw new ApiError(404, "User not found");

		const counts = (await UserList.findAll({ where: { user_id: id, archived_at: null }, attributes: [ "role", [fn("COUNT", col("id")), "count"]], group: ["role"], raw: true }))
		.reduce((acc, c) => {
				acc[c.role === "owner" ? "owned" : "shared"] += Number(c.count);
				return acc;
		}, { owned: 0, shared: 0 });

		const {has_pfp, pfp_version, ...userData} = user.toJSON();
		if (!requestedFields || requestedFields.includes("profilePic")) userData.profilePic = has_pfp ? makeBackendUrl(`/images/profilePic/${id}.png?v=${pfp_version}`) : makeBackendUrl(`/images/profilePic/placeholder.png`);
		
		return { status: 200, content: { userData, ownedListsCount: counts.owned, sharedListsCount: counts.shared } };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const findUsers = async (req) => {
	const { query } = req.query;
	const id = req.user.id;

	try {
		if (!query) throw new ApiError(400, 'No query provided');

		const users = await User.findAll({
			where: {
				id: { [Op.ne]: id },
				username: { [Op.iLike]: `${query}%` }
			},
			attributes: ['id', 'username', 'has_pfp', 'pfp_version'],
			order: [['username', 'ASC']],
			limit: 10,
		}).then(users => users.map(user => {
			const { has_pfp, pfp_version, id: userId, ...userData } = user.toJSON();
			if (!userData.username) return null;
			userData.profilePic = has_pfp ? makeBackendUrl(`/images/profilePic/${userId}.png?v=${pfp_version}`) : makeBackendUrl(`/images/profilePic/placeholder.png`);
			return userData;
		}));

		return { status: 200, content: { users } };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const getUserDetails = async (req) => {
	const id = req.user.id;
	const fields = req.query.fields?.split(",").filter(Boolean);

	try {
		if (!fields || !Array.isArray(fields) || fields.some(field => !SAFE_USER_FIELDS.includes(field))) throw new ApiError(400, "Invalid fields requested");
		
		const user = await User.findByPk(id, { attributes: fields });
		if (!user) throw new ApiError(404, "User not found");

		return { status: 200, content: { userData: user } };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const checkKey = async (req) => {
	const { username, email } = req.body;

	try {
		if (!username && !email) throw new ApiError(400, "No field provided");
		if (username && email) throw new ApiError(400, "Only one field can be checked at a time");

		const where = username ? { username } : { email };
		
		const userCount = await User.count({ where });
		return { status: 200, content: { available: userCount === 0} };
	} catch (error) {
		throw error instanceof ApiError ? error : new ApiError(500, error.message);
	}
};

export const getReservedGifts = async (req, res) => {
	const userId = req.user.id;
	const gifts = await Gift.findAll({
		where: { reserved_by_user_id: userId },
		attributes: ["id", "name", "price", "purchased"],
		include: [{
			model: List,
			attributes: ["name"],
			required: true,
			include: [{
				model: UserList,
				attributes: [],
				where: { user_id: userId, archived_at: null, role: { [Op.in]: ["viewer", "editor"] } },
				required: true,
			}],
		}],
		order: [[List, "name", "ASC"], ["name", "ASC"], ["id", "ASC"]],
	});

	res.set("Cache-Control", "private, no-store");
	return {
		status: 200,
		content: {
			gifts: gifts.map(gift => ({
				id: gift.id,
				name: gift.name,
				price: gift.price,
				purchased: gift.purchased,
				list_name: gift.List.name,
			})),
		},
	};
};

const findAccessibleGift = async (req, options = {}) => {
	const { giftId } = req.params;
	if (!/^\d+$/.test(giftId)) throw new ApiError(404, "Gift not found");
	const gift = await Gift.findByPk(giftId, options);
	if (!gift) throw new ApiError(404, "Gift not found");

	const access = await UserList.findOne({
		where: { user_id: req.user.id, list_id: gift.list_id, archived_at: null },
		attributes: ["role"],
	});
	if (!access) throw new ApiError(404, "Gift not found");
	return { gift, role: access.role };
};

export const getGift = async (req, res) => {
	const { gift: record, role } = await findAccessibleGift(req);
	const gift = giftForMember(record, role, req.user.id);
	res.set("Cache-Control", "private, no-store");
	return { status: 200, content: { gift, role } };
};

export const getGiftPhoto = async (req, res) => {
	const { gift } = await findAccessibleGift(req, { attributes: ["id", "list_id", "has_image", "image_version"] });
	if (!gift.has_image) throw new ApiError(404, "Gift photo not found");

	try {
		const photo = await readFile(giftPhotoPath(gift.id, gift.image_version));
		res.set("Cache-Control", "private, no-store").type("png").send(photo);
	} catch (error) {
		if (error.code === "ENOENT") throw new ApiError(404, "Gift photo not found");
		throw error;
	}
};