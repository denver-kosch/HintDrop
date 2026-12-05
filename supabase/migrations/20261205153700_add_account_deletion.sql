-- A deleted list's content is never copied into the notice.
create table public.removed_list_notices (
    id bigint generated always as identity primary key,
    user_id integer not null references public.users(id) on delete cascade,
    created_at timestamptz not null default now()
);
create index removed_list_notices_user_idx on public.removed_list_notices (user_id, id desc);

create table public.account_deletion_requests (
    target_user_id integer primary key references public.users(id) on delete cascade,
    actor_user_id integer not null references public.users(id) on delete cascade,
    confirmed_username varchar(255) not null,
    expires_at timestamptz not null
);

create table public.deleted_photo_jobs (
    kind text not null check (kind in ('profile', 'gift')),
    object_id integer not null check (object_id > 0),
    primary key (kind, object_id)
);

alter table public.admin_audit drop constraint admin_audit_action_check;
alter table public.admin_audit add constraint admin_audit_action_check
    check (action in ('grant_admin', 'revoke_admin', 'delete_account'));

alter table public.removed_list_notices enable row level security;
alter table public.account_deletion_requests enable row level security;
alter table public.deleted_photo_jobs enable row level security;
revoke all on public.removed_list_notices, public.account_deletion_requests, public.deleted_photo_jobs
    from public, anon, authenticated;
revoke all on sequence public.removed_list_notices_id_seq from public, anon, authenticated;

-- Auth deletion is initiated by the backend. The trigger makes Auth, profile, list
-- and notice changes one transaction. Ordinary dashboard deletions are unchanged
-- unless the backend queued this specific linked account for deletion.
create function public.finish_hintdrop_account_deletion() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
    target_id integer;
    current_username varchar(255);
    actor_id integer;
    owned_ids integer[];
begin
    select u.id, u.username into target_id, current_username from public.users u where u.auth_user_id = old.id for update;
    if not found then return old; end if;

    select r.actor_user_id into actor_id from public.account_deletion_requests r
    where r.target_user_id = target_id and r.confirmed_username = current_username
      and r.expires_at > pg_catalog.now();
    if not found then return old; end if;
    if actor_id = target_id or exists (select 1 from public.admin_grants where user_id = target_id) then
        raise exception 'Cannot delete a staff account through this process';
    end if;

    -- Lock parent lists before counting recipients so invite acceptance cannot race the removal.
    perform l.id from public.lists l
    join public.userlists owner on owner.list_id = l.id
    where owner.user_id = target_id and owner.role = 'owner'
    order by l.id for update of l;

    select coalesce(array_agg(list_id), array[]::integer[]) into owned_ids
    from public.userlists where user_id = target_id and role = 'owner';

    insert into public.removed_list_notices (user_id)
    select member.user_id from public.userlists member
    where member.list_id = any(owned_ids) and member.user_id <> target_id and member.archived_at is null;

    insert into public.deleted_photo_jobs (kind, object_id) values ('profile', target_id) on conflict do nothing;
    insert into public.deleted_photo_jobs (kind, object_id)
    select 'gift', g.id from public.gifts g where g.list_id = any(owned_ids) on conflict do nothing;

    delete from public.lists where id = any(owned_ids);
    update public.gifts set reserved_by_user_id = null, purchased = false where reserved_by_user_id = target_id;
    delete from public.users where id = target_id;
    insert into public.admin_audit (actor_user_id, target_user_id, action)
    values (actor_id, target_id, 'delete_account');
    return old;
end;
$$;
revoke all on function public.finish_hintdrop_account_deletion() from public, anon, authenticated;
create trigger finish_hintdrop_account_deletion
    before delete on auth.users for each row execute function public.finish_hintdrop_account_deletion();
