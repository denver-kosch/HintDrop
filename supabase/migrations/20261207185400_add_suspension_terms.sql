-- Existing suspensions remain indefinite. Null end dates mean indefinite when suspended_at is set.
alter table public.users add column suspended_until timestamptz,
    add constraint users_suspension_term_check
        check (suspended_until is null or (suspended_at is not null and suspended_until > suspended_at));
