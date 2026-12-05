-- Staff roles are separate from legacy profiles and can only be set by the backend.
create table public.admin_grants (
    user_id integer primary key references public.users(id) on delete cascade,
    granted_at timestamptz not null default now()
);

-- Store numeric identifiers, not passwords, tokens, or copies of user records.
-- Audit history survives deletion of a profile.
create table public.admin_audit (
    id bigint generated always as identity primary key,
    actor_user_id integer not null,
    target_user_id integer not null,
    action text not null check (action in ('grant_admin', 'revoke_admin')),
    created_at timestamptz not null default now()
);

alter table public.admin_grants enable row level security;
alter table public.admin_audit enable row level security;
revoke all on public.admin_grants, public.admin_audit from public, anon, authenticated;
revoke all on sequence public.admin_audit_id_seq from public, anon, authenticated;
