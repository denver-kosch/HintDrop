-- Existing reservations covered the full quantity. Copy them only on first setup.
do $$
begin
    lock table public.gifts in share row exclusive mode;
    if to_regclass('public.gift_reservations') is null then
        create table public.gift_reservations (
            gift_id integer not null references public.gifts(id) on delete cascade,
            user_id integer not null references public.users(id) on delete cascade,
            quantity integer not null check (quantity > 0),
            purchased boolean not null default false,
            primary key (gift_id, user_id)
        );
        create index gift_reservations_user_id_idx on public.gift_reservations (user_id);
        insert into public.gift_reservations (gift_id, user_id, quantity, purchased)
        select id, reserved_by_user_id, quantity, purchased
        from public.gifts where reserved_by_user_id is not null;
    end if;
end $$;

alter table public.gift_reservations enable row level security;
revoke all on public.gift_reservations from public;
do $$
declare role_name text;
begin
    for role_name in select rolname from pg_roles where rolname in ('anon', 'authenticated') loop
        execute format('revoke all on public.gift_reservations from %I', role_name);
    end loop;
end $$;

-- Mirror legacy reservation writes between running this migration and updating the backend.
create or replace function public.sync_legacy_gift_reservation() returns trigger
language plpgsql set search_path = '' as $$
begin
    if old.reserved_by_user_id is distinct from new.reserved_by_user_id then
        delete from public.gift_reservations
        where gift_id = old.id and user_id = old.reserved_by_user_id;
        if new.reserved_by_user_id is not null then
            insert into public.gift_reservations (gift_id, user_id, quantity, purchased)
            values (new.id, new.reserved_by_user_id, new.quantity, new.purchased)
            on conflict (gift_id, user_id) do update
            set quantity = excluded.quantity, purchased = excluded.purchased;
        end if;
    elsif old.purchased is distinct from new.purchased and new.reserved_by_user_id is not null then
        update public.gift_reservations set purchased = new.purchased
        where gift_id = new.id and user_id = new.reserved_by_user_id;
    end if;
    return new;
end $$;
revoke all on function public.sync_legacy_gift_reservation() from public;
drop trigger if exists sync_legacy_gift_reservation on public.gifts;
create trigger sync_legacy_gift_reservation after update of reserved_by_user_id, purchased on public.gifts
for each row execute function public.sync_legacy_gift_reservation();
