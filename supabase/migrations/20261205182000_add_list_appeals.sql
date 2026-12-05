create table public.list_appeals (
    id integer generated always as identity primary key,
    list_id integer not null references public.lists(id) on delete cascade,
    owner_user_id integer not null references public.users(id) on delete cascade,
    note text check (char_length(note) between 1 and 500),
    decision text check (decision in ('reopen', 'uphold')),
    created_at timestamptz not null default now(),
    reviewed_at timestamptz,
    reviewed_by_user_id integer references public.users(id) on delete set null,
    dismissed_at timestamptz
);
create unique index list_appeals_one_pending on public.list_appeals (list_id) where decision is null;
create index list_appeals_list_idx on public.list_appeals (list_id, id desc);
create index list_appeals_owner_idx on public.list_appeals (owner_user_id, id desc);
alter table public.list_appeals enable row level security;
revoke all on public.list_appeals from public, anon, authenticated;
revoke all on sequence public.list_appeals_id_seq from public, anon, authenticated;
