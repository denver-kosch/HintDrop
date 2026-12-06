-- Installs a preview and a manual cleanup function. Does not enable a job.
create schema hintdrop_maintenance;
revoke all on schema hintdrop_maintenance from public, anon, authenticated;

create view hintdrop_maintenance.expired_moderation as
    select 'list_reports'::text as category, r.id::bigint as id
    from public.list_reports r
    where (r.decision = 'dismiss' and r.reviewed_at < now() - interval '30 days')
       or (r.decision in ('close_list', 'confirm_violation')
           and r.reviewed_at < now() - interval '180 days'
           and not exists (
               select 1 from public.list_appeals a
               where a.list_id = r.list_id
                 and (a.decision is null or a.reviewed_at >= now() - interval '180 days')
           ))
    union all
    select 'list_report_updates', u.id::bigint
    from public.list_report_updates u
    where (u.decision = 'dismiss' and u.reviewed_at < now() - interval '30 days')
       or (u.decision in ('close_list', 'confirm_violation')
           and u.reviewed_at < now() - interval '180 days')
    union all
    select 'moderation_strikes', s.id::bigint
    from public.moderation_strikes s
    where greatest(s.created_at, s.voided_at) < now() - interval '180 days'
      and not exists (
          -- Keep the record used to avoid counting reports of the same incident twice.
          select 1 from public.list_reports r
          where r.list_id = s.list_id and r.reviewed_at is null and r.created_at <= s.created_at
      )
      and not exists (
          select 1 from public.list_appeals a
          where a.list_id = s.list_id
            and (a.decision is null or a.reviewed_at >= now() - interval '180 days')
      )
    union all
    select 'admin_audit', a.id
    from public.admin_audit a
    where a.created_at < now() - interval '180 days';

revoke all on hintdrop_maintenance.expired_moderation from public, anon, authenticated;

create function hintdrop_maintenance.clean_moderation(apply_changes boolean default false)
returns table(category text, row_count bigint)
language plpgsql
security invoker
set search_path = pg_catalog
as $$
begin
    if apply_changes is distinct from true then
        return query
            select e.category, count(*)
            from hintdrop_maintenance.expired_moderation e
            group by e.category order by e.category;
        return;
    end if;

    return query
        with expired as materialized (
            select e.category, e.id from hintdrop_maintenance.expired_moderation e
        ), removed_reports as (
            delete from public.list_reports r using expired e
            where e.category = 'list_reports' and r.id = e.id returning r.id
        ), removed_updates as (
            delete from public.list_report_updates u using expired e
            where e.category = 'list_report_updates' and u.id = e.id returning u.id
        ), removed_strikes as (
            delete from public.moderation_strikes s using expired e
            where e.category = 'moderation_strikes' and s.id = e.id
              and greatest(s.created_at, s.voided_at) < now() - interval '180 days'
            returning s.id
        ), removed_audit as (
            delete from public.admin_audit a using expired e
            where e.category = 'admin_audit' and a.id = e.id returning a.id
        )
        select 'admin_audit'::text, count(*) from removed_audit
        union all select 'list_report_updates', count(*) from removed_updates
        union all select 'list_reports', count(*) from removed_reports
        union all select 'moderation_strikes', count(*) from removed_strikes;
end;
$$;

revoke all on function hintdrop_maintenance.clean_moderation(boolean) from public, anon, authenticated;
