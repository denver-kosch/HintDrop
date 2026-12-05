-- Changes to this flag are visible only to the user who reserved the gift.
alter table public.gifts add column if not exists purchased boolean not null default false;
