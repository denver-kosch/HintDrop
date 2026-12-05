-- A suspension blocks HintDrop access without changing Supabase Auth or deleting app data.
alter table public.users add column suspended_at timestamptz;

alter table public.admin_audit drop constraint admin_audit_action_check;
alter table public.admin_audit add constraint admin_audit_action_check
    check (action in ('grant_admin', 'revoke_admin', 'delete_account', 'suspend_account', 'restore_account'));
