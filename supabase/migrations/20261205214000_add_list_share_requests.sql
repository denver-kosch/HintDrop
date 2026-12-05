alter table public.users add column if not exists list_requests_enabled boolean not null default true;

create table if not exists public.user_blocks (
    blocker_id integer not null references public.users(id) on delete cascade,
    blocked_id integer not null references public.users(id) on delete cascade,
    created_at timestamptz not null default now(),
    primary key (blocker_id, blocked_id),
    check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked on public.user_blocks (blocked_id);

create table if not exists public.list_share_requests (
    id integer generated always as identity primary key,
    list_id integer not null references public.lists(id) on delete cascade,
    sender_id integer not null references public.users(id) on delete cascade,
    recipient_id integer not null references public.users(id) on delete cascade,
    role text not null check (role in ('viewer', 'editor')),
    status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'closed')),
    created_at timestamptz not null default now(),
    resolved_at timestamptz,
    check (sender_id <> recipient_id)
);
create unique index if not exists list_share_requests_pending_pair
    on public.list_share_requests (sender_id, recipient_id) where status = 'pending';
create index if not exists list_share_requests_recipient on public.list_share_requests (recipient_id, status, id desc);
create index if not exists list_share_requests_sender on public.list_share_requests (sender_id, created_at);
create index if not exists list_share_requests_list on public.list_share_requests (list_id);

create table if not exists public.user_reports (
    id integer generated always as identity primary key,
    reporter_id integer not null references public.users(id) on delete cascade,
    reported_id integer not null references public.users(id) on delete cascade,
    source_list_id integer references public.lists(id) on delete set null,
    reason text not null check (reason in ('spam', 'harassment', 'other')),
    details text check (char_length(details) between 1 and 500),
    created_at timestamptz not null default now(),
    reviewed_at timestamptz,
    reviewed_by integer references public.users(id) on delete set null,
    check (reporter_id <> reported_id)
);
create unique index if not exists user_reports_pending_pair on public.user_reports (reporter_id, reported_id)
    where reviewed_at is null;
create index if not exists user_reports_queue on public.user_reports (id desc) where reviewed_at is null;
create index if not exists user_reports_reported on public.user_reports (reported_id);

alter table public.list_share_requests enable row level security;
alter table public.user_reports enable row level security;
alter table public.user_blocks enable row level security;
revoke all on public.list_share_requests, public.user_reports, public.user_blocks from public;
revoke all on sequence public.list_share_requests_id_seq, public.user_reports_id_seq from public;
do $$
declare role_name text;
begin
    for role_name in select rolname from pg_roles where rolname in ('anon', 'authenticated') loop
        execute format('revoke all on public.list_share_requests, public.user_reports, public.user_blocks from %I', role_name);
        execute format('revoke all on sequence public.list_share_requests_id_seq, public.user_reports_id_seq from %I', role_name);
    end loop;
end $$;
