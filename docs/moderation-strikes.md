# Moderation strikes

Staff can see a chronological history under **Admin → Strikes**. Search by exact
username to see that account's history and its active and 90-day counts.

- Reports alone never count. **Dismiss report** does not record a strike.
- **Close list** on an open list or **Confirm violation without closing** records
  a strike for the list owner if it is a new incident. Reports already pending for
  a list when a strike was recorded count together. Resolving additional reports
  while a list is closed doesn't create another strike. Review later reports for
  whether they describe a genuinely new incident before confirming them.
- Reopening a list on appeal doesn't automatically remove its strike. A
  superadmin can **Void strike** if the original decision was wrong. It stays
  visible in history but no longer counts.
- Strike counts never suspend an account automatically. Historical reports from
  before this feature aren't counted retroactively.

Apply `supabase/migrations/20261206022000_add_moderation_strikes.sql` to the
NAS backend's existing Supabase project, then deploy the matching backend and
frontend. Strikes are staff-only: do not add the routes to the public filter.
