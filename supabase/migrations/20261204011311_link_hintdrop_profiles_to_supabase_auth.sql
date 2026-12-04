-- Map a verified Supabase account to the existing numeric HintDrop profile.
-- Legacy test login remains available in the local-only development setup.
alter table public.users
    add column auth_user_id uuid unique references auth.users(id),
    alter column password_hash drop not null,
    add constraint users_has_login check (auth_user_id is not null or password_hash is not null);
