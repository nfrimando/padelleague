-- Contract cleanup after the 2026-12-24 deploy. Apply by hand (never `db push`).
--
-- Drops what only the old code used. Rows of every dropped table (and the dropped
-- players ladder columns) were backed up as JSON outside the repo before this ran
-- (~/Documents/padelleague-backups/2026-12-24-contract/). backfill_assessments() was re-run
-- first and copied nothing new (87 assessments, 314 raters).
--
-- No CASCADE: an unexpected dependent object makes this fail instead of vanishing with it.
-- players.is_ladder_opt_in stays for now: browser code still selects it
-- (PUBLIC_PLAYER_COLUMNS); it goes in 20261228000002 after that code is deployed.

begin;

-- ── PayMongo (removed; payments are marked by hand) ─────────────────────────
drop table public.payments_paymongo;
drop table public.webhook_events;

-- ── Ladder (retired; code in archive/ladder) ────────────────────────────────
drop table
  public.ladder_cycle_duo_tiers,
  public.ladder_cycle_results,
  public.ladder_cycle_tiers,
  public.ladder_duo_cycle_results,
  public.ladder_duo_standing_events,
  public.ladder_duo_queue_entries,
  public.ladder_duo_matches,
  public.ladder_duos,
  public.ladder_standing_events,
  public.ladder_queue_entries,
  public.ladder_matches,
  public.ladder_strike_adjustments,
  public.ladder_cycles,
  public.ladder_tiers;

drop function public.ladder_duo_lock_members(bigint, bigint);
drop function public.ladder_duo_members_busy(bigint, bigint, bigint, bigint);
drop function public.ladder_duo_queue_cancel_match(bigint, text, bigint);
drop function public.ladder_duo_queue_create_match(bigint, bigint, uuid[], timestamp with time zone);
drop function public.ladder_duo_queue_join(bigint, bigint, bigint, bigint);
drop function public.ladder_match_mode_exclusive();
drop function public.ladder_queue_cancel_match(bigint, text, bigint);
drop function public.ladder_queue_create_match(bigint, bigint, uuid[], bigint[], bigint[], timestamp with time zone);

alter table public.players drop column ladder_auto_requeue;

-- ── Court reviews (removed from the site; 0 rows) ───────────────────────────
drop function public.get_venue_review_summary();
drop table public.venue_reviews;

-- ── Legacy peer-assessment tables (replaced by assessments + assessment_raters) ──
drop function public.backfill_assessments();
drop table public.recalibration_respondents;
drop table public.recalibration_requests;
drop table public.signups_players_referrers;

-- ── Retired check values (0 rows use them) ──────────────────────────────────
alter table public.signups_events drop constraint signups_events_status_check;
alter table public.signups_events add constraint signups_events_status_check
  check (status = any (array['applied', 'accepted', 'waitlisted', 'cancelled']));

alter table public.venues drop constraint venues_venue_type_check;
alter table public.venues add constraint venues_venue_type_check
  check (venue_type is null or venue_type = any (array[
    'Club', 'Resort', 'Multi-sport', 'Public court', 'Residential', 'Rental', 'Private home', 'Institution'
  ]));

commit;
