-- Keep the reason only while a deletion request is awaiting review.
create table public.admin_deletion_reviews (
    id integer generated always as identity primary key,
    target_user_id integer not null unique references public.users(id) on delete cascade,
    requested_by_user_id integer not null,
    reason text not null check (char_length(btrim(reason)) between 1 and 500),
    created_at timestamptz not null default now()
);
alter table public.admin_deletion_reviews enable row level security;
revoke all on public.admin_deletion_reviews from public, anon, authenticated;
revoke all on sequence public.admin_deletion_reviews_id_seq from public, anon, authenticated;

alter table public.admin_audit drop constraint admin_audit_action_check;
alter table public.admin_audit add constraint admin_audit_action_check
    check (action in ('grant_admin', 'revoke_admin', 'delete_account', 'suspend_account', 'restore_account',
        'request_deletion', 'dismiss_deletion_request'));
