# HintDrop beta retention

Daily cleanup is enabled in HintDrop Dev at 08:30 UTC. On another database,
apply the Strikes and retention-function migrations first, then run this read-only preview in Supabase:

~~~sql
select * from hintdrop_maintenance.clean_moderation();
~~~

The preview only returns counts, with no rows for categories without matches.
It does not change anything. Review the first count before running with
true or enabling a schedule. Neither step can restore deleted rows.

- Dismissed list reports and their reporter notices: eligible after 30 days.
- Confirmed list reports, their notices, strikes, and admin audit entries:
  normally eligible after 180 days. List reports and strikes wait for open
  appeals or recent appeal decisions; strikes also wait for overlapping
  pending reports and for 180 days after being voided, if applicable.
- Unresolved reports, appeal records, user reports without explicit verdicts,
  account/list/gift content, blocks, and role/suspension state are not cleanup
  targets. Reporter notices are separate rows and expire by their own clock.

The separate schedule migration enables Supabase Cron and creates the daily
job named hintdrop-moderation-retention (30 8 * * *, UTC) with this command:

~~~sql
select * from hintdrop_maintenance.clean_moderation(true);
~~~

Verify the first run under the job's History. Toggle the job inactive in
Supabase Cron if you need to stop it. The function migration by itself neither installs
Cron nor schedules a deletion. No TrueNAS backend image update is needed.

## Outside this database job

- **Request logs:** a 30-day target is separate from this job. Confirm actual
  retention in Cloudflare and Supabase, and configure the TrueNAS app's log
  collection/rotation. Docker rotation by file size is not a 30-day TTL.
- **Database backups:** confirm the configured Supabase plan and backup or
  point-in-time recovery window, including whether anyone makes manual exports.
- **Photo snapshots:** Denver confirmed they are not currently set up on
  TrueNAS. If enabled later, document the actual expiry then.
- Do not publish the proposed deadlines as active until the relevant controls
  are set up and verified.
