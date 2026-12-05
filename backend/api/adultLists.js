import { List, UserList, sequelize } from '../models.js';
import { ApiError } from '../functions.js';

export const adultList = list => Boolean(list?.adult_by_owner || list?.adult_by_staff);
export const needsAdultConfirmation = (list, membership) => adultList(list) && membership?.role !== 'owner'
    && (!Number.isInteger(list.adult_version) || membership?.adult_ack_version !== list.adult_version);

export const checkListOpen = list => {
    if (list?.closed_at) throw new ApiError(403, 'HintDrop staff closed this list.', 'LIST_CLOSED');
};

export const checkAdultList = (list, membership) => {
    checkListOpen(list);
    if (needsAdultConfirmation(list, membership)) {
        throw new ApiError(403, 'Open the 18+ list and confirm your age first.', 'LIST_ADULT_WARNING');
    }
};

export const setAdultFlag = (list, field, value) => {
    if (typeof value !== 'boolean') throw new ApiError(400, 'The 18+ flag must be true or false.');
    if (list[field] === value) return;
    list[field] = value;
    list.adult_version++;
};

export const confirmAdultList = async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.body?.isAdult !== true) throw new ApiError(400, 'Confirm that you are 18 or older.');
    const listId = Number(req.params.listId);
    if (!Number.isInteger(listId) || listId < 1 || listId > 2147483647) throw new ApiError(404, 'List not found.');
    return sequelize.transaction(async transaction => {
        const list = await List.findByPk(listId, { transaction, lock: transaction.LOCK.SHARE });
        if (!list) throw new ApiError(404, 'List not found or access denied.');
        const membership = await UserList.findOne({
            where: { user_id: req.user.id, list_id: list.id, archived_at: null },
            transaction, lock: true,
        });
        if (!membership) throw new ApiError(404, 'List not found or access denied.');
        checkListOpen(list);
        if (adultList(list) && membership.role !== 'owner' && membership.adult_ack_version !== list.adult_version) {
            await membership.update({ adult_ack_version: list.adult_version }, { transaction });
        }
        return { status: 200 };
    });
};
