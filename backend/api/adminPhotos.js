// Only use the linked Google identity, not editable account metadata.
export const googleProfilePhoto = `(
    select photo.url from auth.identities i
    cross join lateral (values
        (1, i.identity_data->>'avatar_url'),
        (2, i.identity_data->>'picture')
    ) as photo(priority, url)
    where i.user_id = u.auth_user_id and i.provider = 'google'
      and photo.url ~ '^https://lh[0-9]+[.]googleusercontent[.]com/(a|a-)/[A-Za-z0-9_=-]+$'
    order by i.last_sign_in_at desc nulls last, i.id, photo.priority
    limit 1
)`;
