-- Self-service uses the same cleanup, with the account owner recorded as the actor.
create or replace function public.finish_hintdrop_account_deletion() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
    target_id integer;
    current_username varchar(255);
    actor_id integer;
    request_username varchar(255);
    request_expires timestamptz;
    owned_ids integer[];
begin
    select u.id, u.username into target_id, current_username from public.users u where u.auth_user_id = old.id for update;
    if not found then return old; end if;

    select r.actor_user_id, r.confirmed_username, r.expires_at into actor_id, request_username, request_expires
    from public.account_deletion_requests r where r.target_user_id = target_id;
    if not found then return old; end if;
    if request_username <> current_username or request_expires <= pg_catalog.now() then
        raise exception 'Account deletion confirmation is no longer valid';
    end if;
    if exists (select 1 from public.admin_grants where user_id = target_id) then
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
