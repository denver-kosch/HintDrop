import { QueryTypes } from "sequelize";
import { sequelize } from "../models.js";

export const reservationStatus = (quantity, reservations, viewerId) => {
    const mine = reservations.find(row => Number(row.user_id) === Number(viewerId));
    const reserved = reservations.reduce((total, row) => total + row.quantity, 0);
    const availableQuantity = Math.max(0, quantity - reserved);
    return {
        reservation: mine ? "mine" : availableQuantity ? "available" : "taken",
        availableQuantity,
        reservedQuantity: mine?.quantity ?? 0,
        ...(mine ? { purchased: mine.purchased } : {}),
    };
};

export const readReservations = (ids, transaction) => ids.length
    ? sequelize.query(`
        select gift_id, user_id, quantity, purchased
        from public.gift_reservations where gift_id = any($1::integer[])
    `, { bind: [ids], type: QueryTypes.SELECT, transaction })
    : Promise.resolve([]);

export const releaseListReservations = (db, transaction, userId, listId) =>
    db.query(`
        delete from public.gift_reservations r using public.gifts g
        where r.gift_id = g.id and g.list_id = $1 and r.user_id = $2
    `, { bind: [listId, userId], transaction });
