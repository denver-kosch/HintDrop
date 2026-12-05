create table public.list_reports (
    id integer generated always as identity primary key,
    list_id integer not null references public.lists(id) on delete cascade,
    reporter_user_id integer not null references public.users(id) on delete cascade,
    reason text not null check (reason in ('unmarked_adult', 'unsafe', 'spam', 'other')),
    details text check (char_length(details) between 1 and 500),
    created_at timestamptz not null default now(),
    reviewed_at timestamptz,
    reviewed_by_user_id integer references public.users(id) on delete set null
);

create unique index list_reports_one_pending on public.list_reports (list_id, reporter_user_id) where reviewed_at is null;
create index list_reports_queue on public.list_reports (id desc) where reviewed_at is null;
create index list_reports_list on public.list_reports (list_id);
create index list_reports_reporter on public.list_reports (reporter_user_id);

alter table public.list_reports enable row level security;
revoke all on public.list_reports from public, anon, authenticated;
revoke all on sequence public.list_reports_id_seq from public, anon, authenticated;
