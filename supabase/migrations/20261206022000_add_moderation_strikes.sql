create table public.moderation_strikes (
    id integer generated always as identity primary key,
    user_id integer not null references public.users(id) on delete cascade,
    list_id integer not null,
    report_id integer not null unique,
    reason text not null check (reason in ('unmarked_adult', 'unsafe', 'spam', 'other')),
    outcome text not null check (outcome in ('close_list', 'confirm_violation')),
    created_at timestamptz not null default now(),
    recorded_by integer references public.users(id) on delete set null,
    voided_at timestamptz,
    voided_by integer references public.users(id) on delete set null
);
create index moderation_strikes_user on public.moderation_strikes (user_id, created_at desc) where voided_at is null;
create index moderation_strikes_incident on public.moderation_strikes (list_id, created_at desc);
alter table public.moderation_strikes enable row level security;
revoke all on public.moderation_strikes from public, anon, authenticated;
revoke all on sequence public.moderation_strikes_id_seq from public, anon, authenticated;

alter table public.list_reports drop constraint list_reports_decision_check;
alter table public.list_reports add constraint list_reports_decision_check
    check (decision in ('close_list', 'dismiss', 'confirm_violation'));
alter table public.list_report_updates drop constraint list_report_updates_decision_check;
alter table public.list_report_updates add constraint list_report_updates_decision_check
    check (decision in ('close_list', 'dismiss', 'confirm_violation'));
