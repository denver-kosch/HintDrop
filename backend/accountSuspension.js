export const isSuspended = (account, now = Date.now()) =>
    Boolean(account.suspended_at) && (!account.suspended_until || new Date(account.suspended_until).getTime() > now);

// Use with queries that alias public.users as u.
export const activeSuspension = '(u.suspended_at is not null and (u.suspended_until is null or u.suspended_until > now()))';
