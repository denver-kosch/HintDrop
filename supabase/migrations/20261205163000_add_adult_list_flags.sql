-- Manual owner and staff flags are independent. Changing either flag invalidates old confirmations.
alter table public.lists
    add column if not exists adult_by_owner boolean not null default false,
    add column if not exists adult_by_staff boolean not null default false,
    add column if not exists adult_version integer not null default 0;
alter table public.userlists add column if not exists adult_ack_version integer;
