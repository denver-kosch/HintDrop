import { QueryTypes } from 'sequelize';
import { ApiError } from '../functions.js';
import { sequelize } from '../models.js';

export const getRemovalNotices = async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const notices = await sequelize.query(`
        select id::text, created_at
        from public.removed_list_notices where user_id = $1 order by id desc limit 25
    `, { bind: [req.user.id], type: QueryTypes.SELECT });
    return { status: 200, content: { notices } };
};

export const dismissRemovalNotice = async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const id = req.params.id;
    if (!/^[1-9]\d{0,17}$/.test(id)) throw new ApiError(400, 'Invalid notice ID');
    await sequelize.query('delete from public.removed_list_notices where id = $1 and user_id = $2',
        { bind: [id, req.user.id] });
    return { status: 200 };
};
