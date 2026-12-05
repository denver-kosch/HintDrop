alter table public.lists add column if not exists closed_at timestamptz;

alter table public.list_reports
    add column decision text check (decision in ('close_list', 'dismiss'));

-- Outcomes remain available to the reporter even if the list is later deleted.
create table public.list_report_updates (
    id integer generated always as identity primary key,
    reporter_user_id integer not null references public.users(id) on delete cascade,
    decision text not null check (decision in ('close_list', 'dismiss')),
    reviewed_at timestamptz not null default now()
);
create index list_report_updates_recipient on public.list_report_updates (reporter_user_id, id desc);
alter table public.list_report_updates enable row level security;
revoke all on public.list_report_updates from public, anon, authenticated;
revoke all on sequence public.list_report_updates_id_seq from public, anon, authenticated;
