create table if not exists public.app_feedback (
    id integer generated always as identity primary key,
    user_id integer not null references public.users(id) on delete cascade,
    category text not null check (category in ('bug', 'suggestion', 'confusing')),
    message text not null check (char_length(btrim(message)) between 1 and 1500),
    created_at timestamptz not null default now(),
    reviewed_at timestamptz,
    reviewed_by integer references public.users(id) on delete set null
);
create index if not exists app_feedback_sender on public.app_feedback (user_id, created_at desc);
create index if not exists app_feedback_pending on public.app_feedback (id desc) where reviewed_at is null;

alter table public.app_feedback enable row level security;
revoke all on public.app_feedback from public;
revoke all on sequence public.app_feedback_id_seq from public;
do $$
declare role_name text;
begin
    for role_name in select rolname from pg_roles where rolname in ('anon', 'authenticated') loop
        execute format('revoke all on public.app_feedback from %I', role_name);
        execute format('revoke all on sequence public.app_feedback_id_seq from %I', role_name);
    end loop;
end $$;
