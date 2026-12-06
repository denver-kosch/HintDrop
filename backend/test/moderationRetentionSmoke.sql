-- Run only in a disposable database with the retention migration applied.
begin;

insert into public.users (id, username, email, password_hash) values
    (1, 'retention-owner', 'owner@example.test', 'unused'),
    (2, 'retention-reporter', 'reporter@example.test', 'unused');
insert into public.lists (id, name) values
    (1, 'Dismissed'), (2, 'Expired'), (3, 'Pending duplicate'), (4, 'Open appeal');
insert into public.list_reports (list_id, reporter_user_id, reason, decision, created_at, reviewed_at) values
    (1, 2, 'other', 'dismiss', now() - interval '32 days', now() - interval '31 days'),
    (1, 2, 'other', 'dismiss', now() - interval '30 days', now() - interval '30 days'),
    (2, 2, 'other', 'close_list', now() - interval '200 days', now() - interval '190 days'),
    (3, 2, 'other', null, now() - interval '202 days', null),
    (4, 2, 'other', 'close_list', now() - interval '200 days', now() - interval '190 days');
insert into public.list_appeals (list_id, owner_user_id) values (4, 1);
insert into public.moderation_strikes (user_id, list_id, report_id, reason, outcome, created_at, voided_at) values
    (1, 2, 100, 'other', 'close_list', now() - interval '190 days', null),
    (1, 3, 101, 'other', 'close_list', now() - interval '190 days', null),
    (1, 4, 102, 'other', 'close_list', now() - interval '190 days', null),
    (1, 2, 103, 'other', 'close_list', now() - interval '190 days', now() - interval '15 days');
insert into public.list_report_updates (reporter_user_id, decision, reviewed_at) values
    (2, 'dismiss', now() - interval '31 days'),
    (2, 'close_list', now() - interval '181 days'),
    (2, 'close_list', now() - interval '180 days');
insert into public.admin_audit (actor_user_id, target_user_id, action, created_at) values
    (1, 2, 'grant_admin', now() - interval '181 days'),
    (1, 2, 'grant_admin', now() - interval '180 days');

do $$
declare
    expected jsonb := '{"list_reports":2,"list_report_updates":2,"moderation_strikes":1,"admin_audit":1}';
    actual jsonb;
begin
    if has_schema_privilege('anon', 'hintdrop_maintenance', 'usage')
        or has_function_privilege('authenticated', 'hintdrop_maintenance.clean_moderation(boolean)', 'execute') then
        raise exception 'Cleanup should not be accessible to app users';
    end if;
    select jsonb_object_agg(category, row_count) into actual from hintdrop_maintenance.clean_moderation();
    if actual is distinct from expected then raise exception 'Incorrect preview: %', actual; end if;
    perform * from hintdrop_maintenance.clean_moderation(null);
    if (select count(*) from public.list_reports) <> 5 then raise exception 'Preview changed records'; end if;
    select jsonb_object_agg(category, row_count) into actual from hintdrop_maintenance.clean_moderation(true);
    if actual is distinct from expected then raise exception 'Incorrect deletes: %', actual; end if;
    if (select count(*) from hintdrop_maintenance.clean_moderation()) <> 0
        or (select array_agg(list_id order by list_id) from public.list_reports) <> array[1,3,4]
        or (select array_agg(report_id order by report_id) from public.moderation_strikes) <> array[101,102,103]
        or (select count(*) from public.lists) <> 4
        or (select count(*) from public.users) <> 2 then
        raise exception 'Some protected records were changed or some expired records remain';
    end if;
end;
$$;

rollback;
