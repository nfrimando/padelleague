-- Peer assessments (expand step).
--
-- One concept for "peers rate a player": a new member applicant (kind 'applicant', the
-- average becomes players.initial_rating) or an existing player asking for a re-rating
-- (kind 'recalibration', the average becomes a 'recalibration' ledger event).
--
-- Replaces signups_players_referrers (applicant raters), recalibration_requests and
-- recalibration_respondents. The old tables stay (read-only once the new code is deployed)
-- until a contract migration drops them. legacy_* columns keep the backfill idempotent;
-- run `select public.backfill_assessments();` again right after the deploy to pick up
-- rows the old code wrote in between.

create table if not exists public.assessments (
  id                      bigint generated always as identity primary key,
  kind                    text not null check (kind in ('applicant', 'recalibration')),
  application_id          uuid unique references public.signups_players(id) on delete cascade,
  player_id               bigint references public.players(player_id) on delete cascade,
  status                  text not null default 'pending'
                            check (status in ('pending', 'resolved', 'cancelled')),
  outcome                 text check (outcome in ('approved', 'retained', 'updated')),
  rating_at_request       numeric,
  requestor_notes         text,
  computed_average        numeric,
  resolved_rating         numeric,
  admin_notes             text,
  requested_at            timestamptz not null default now(),
  resolved_at             timestamptz,
  resolved_by             uuid references auth.users(id),
  legacy_recalibration_id bigint unique,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint assessments_subject check (
    (kind = 'applicant' and application_id is not null)
    or (kind = 'recalibration' and player_id is not null and rating_at_request is not null)
  ),
  constraint assessments_outcome check (
    (status = 'resolved') = (outcome is not null)
  )
);

create index if not exists idx_assessments_pending on public.assessments (kind, requested_at)
  where status = 'pending';
create index if not exists idx_assessments_player on public.assessments (player_id, requested_at desc);

create table if not exists public.assessment_raters (
  id                   bigint generated always as identity primary key,
  assessment_id        bigint not null references public.assessments(id) on delete cascade,
  rater_player_id      bigint not null references public.players(player_id) on delete cascade,
  rating               numeric check (rating is null or rating >= 0),
  notes                text,
  survey_answers       jsonb,
  invited              boolean not null default true,  -- false = legacy self-added community vote
  added_by             uuid references auth.users(id),
  submitted_at         timestamptz,
  legacy_referrer_id   uuid unique,
  legacy_respondent_id bigint unique,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint assessment_raters_unique unique (assessment_id, rater_player_id)
);

create index if not exists idx_assessment_raters_rater on public.assessment_raters (rater_player_id);

-- Only service-role API routes touch these tables.
alter table public.assessments enable row level security;
alter table public.assessment_raters enable row level security;
revoke all on public.assessments from anon, authenticated;
revoke all on public.assessment_raters from anon, authenticated;

-- Idempotent copy from the legacy tables. Upserts, so a re-run refreshes legacy rows, but
-- never a row the new code has touched since (its updated_at is newer than the legacy one).
create or replace function public.backfill_assessments()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Applicants: one assessment per membership application.
  insert into assessments (
    kind, application_id, player_id, status, outcome, resolved_rating,
    requested_at, resolved_at, created_at, updated_at
  )
  select
    'applicant',
    sp.id,
    sp.player_id,
    case sp.status when 'accepted' then 'resolved' when 'cancelled' then 'cancelled' else 'pending' end,
    case when sp.status = 'accepted' then 'approved' end,
    case when sp.status = 'accepted' then p.initial_rating end,
    sp.created_at,
    case when sp.status in ('accepted', 'cancelled') then sp.updated_at end,
    sp.created_at,
    sp.updated_at
  from signups_players sp
  left join players p on p.player_id = sp.player_id
  on conflict (application_id) do update set
    player_id       = excluded.player_id,
    status          = excluded.status,
    outcome         = excluded.outcome,
    resolved_rating = excluded.resolved_rating,
    resolved_at     = excluded.resolved_at,
    updated_at      = excluded.updated_at
  where assessments.updated_at <= excluded.updated_at;

  insert into assessment_raters (
    assessment_id, rater_player_id, rating, notes, survey_answers, invited,
    submitted_at, legacy_referrer_id, created_at, updated_at
  )
  select
    a.id, r.referrer_player_id, r.initial_rating, r.notes, r.survey_answers, r.is_named_referrer,
    case when r.initial_rating is not null then r.updated_at end,
    r.id, r.created_at, r.updated_at
  from signups_players_referrers r
  join assessments a on a.application_id = r.signup_id
  on conflict (legacy_referrer_id) do update set
    rating         = excluded.rating,
    notes          = excluded.notes,
    survey_answers = excluded.survey_answers,
    invited        = excluded.invited,
    submitted_at   = excluded.submitted_at,
    updated_at     = excluded.updated_at
  where assessment_raters.updated_at <= excluded.updated_at;

  -- Recalibrations.
  insert into assessments (
    kind, player_id, status, outcome, rating_at_request, requestor_notes, computed_average,
    resolved_rating, admin_notes, requested_at, resolved_at, resolved_by,
    legacy_recalibration_id, created_at, updated_at
  )
  select
    'recalibration', rr.player_id, rr.status, rr.outcome, rr.rating_at_request, rr.requestor_notes,
    rr.computed_average, rr.resolved_rating, rr.admin_notes, rr.requested_at, rr.resolved_at,
    rr.resolved_by, rr.id, rr.created_at, rr.updated_at
  from recalibration_requests rr
  on conflict (legacy_recalibration_id) do update set
    status           = excluded.status,
    outcome          = excluded.outcome,
    requestor_notes  = excluded.requestor_notes,
    computed_average = excluded.computed_average,
    resolved_rating  = excluded.resolved_rating,
    admin_notes      = excluded.admin_notes,
    resolved_at      = excluded.resolved_at,
    resolved_by      = excluded.resolved_by,
    updated_at       = excluded.updated_at
  where assessments.updated_at <= excluded.updated_at;

  insert into assessment_raters (
    assessment_id, rater_player_id, rating, notes, survey_answers, invited, added_by,
    submitted_at, legacy_respondent_id, created_at, updated_at
  )
  select
    a.id, rs.player_id, rs.rating, rs.notes, rs.survey_answers, true, rs.added_by,
    rs.submitted_at, rs.id, rs.created_at, rs.updated_at
  from recalibration_respondents rs
  join assessments a on a.legacy_recalibration_id = rs.recalibration_id
  on conflict (legacy_respondent_id) do update set
    rating         = excluded.rating,
    notes          = excluded.notes,
    survey_answers = excluded.survey_answers,
    submitted_at   = excluded.submitted_at,
    updated_at     = excluded.updated_at
  where assessment_raters.updated_at <= excluded.updated_at;

  -- Averages for applicants (recalibrations carry their own computed_average).
  update assessments a
  set computed_average = s.avg_rating
  from (
    select assessment_id, round(avg(rating), 2) as avg_rating
    from assessment_raters
    where rating is not null
    group by assessment_id
  ) s
  where s.assessment_id = a.id
    and a.kind = 'applicant'
    and (a.status <> 'resolved' or a.computed_average is null)
    and a.computed_average is distinct from s.avg_rating;

  return jsonb_build_object(
    'assessments', (select count(*) from assessments),
    'raters', (select count(*) from assessment_raters)
  );
end;
$$;

revoke all on function public.backfill_assessments() from public, anon, authenticated;

select public.backfill_assessments();
