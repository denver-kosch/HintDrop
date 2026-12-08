begin;

-- Only duplicate requests for the same list are restricted.
create unique index if not exists list_share_requests_pending_list
    on public.list_share_requests (sender_id, recipient_id, list_id) where status = 'pending';
drop index if exists public.list_share_requests_pending_pair;

commit;
