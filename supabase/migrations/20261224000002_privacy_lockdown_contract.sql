-- Privacy lockdown, step 2 (contract).
--
-- Revised 2026-12-24 after the legacy drops (20261228000001): no is_ladder_opt_in grant (the
-- column goes in 20261228000002) and no webhook_events step (table dropped).
--
-- APPLY ONLY AFTER the app code that uses PUBLIC_PLAYER_COLUMNS, the player
-- directory RPCs and the player_id-based prediction reads is deployed. Older
-- clients select players.name/email directly and break once this runs.
--
-- Rule: only members/admins see real names, photos and contact details
-- (see src/lib/playerPrivacy.ts). Server code uses the service role and is
-- unaffected.

begin;

-- ── players: browser roles may select only the public columns ───────────────
revoke select on public.players from anon, authenticated;
grant select (
  player_id,
  nickname,
  initial_rating,
  is_duel_roulette_opt_in,
  is_profile_complete,
  is_public,
  created_at,
  updated_at
) on public.players to anon, authenticated;

-- ── predictions: hide the predictor's email ─────────────────────────────────
revoke select on public.predictions from anon, authenticated;
grant select (
  id,
  player_id,
  match_id,
  type,
  prediction,
  pick_probability,
  created_at,
  updated_at,
  voided_at,
  void_reason
) on public.predictions to anon, authenticated;

-- (webhook_events: dropped in 20261228000001, so nothing to lock here.)

-- ── signups_players (membership applications): server/admin API only ───────
drop policy if exists "Enable read access for all users" on public.signups_players;

-- ── player_claims: own claims (by auth email) or admin ─────────────────────
drop policy if exists "Enable read access for all users" on public.player_claims;
-- Its admin ALL policy had WITH CHECK but no USING, and every write goes through
-- service-role API routes, so drop it rather than fix it.
drop policy if exists "admins can create, update, delete player_claims" on public.player_claims;
create policy "read own player_claims or admin"
  on public.player_claims
  for select
  to authenticated
  using (
    public.is_admin()
    or lower(claimed_by_email) = lower(auth.jwt() ->> 'email')
  );

-- ── signups_events: own signups (linked player or pending claim) or admin ──
create or replace function public.my_player_ids()
returns setof bigint
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.player_id::bigint
  from public.players p
  where coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(p.email) = lower(auth.jwt() ->> 'email')
  union
  select pc.player_id::bigint
  from public.player_claims pc
  where coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(pc.claimed_by_email) = lower(auth.jwt() ->> 'email')
    and pc.status in ('pending', 'approved')
    and pc.player_id is not null;
$$;
revoke all on function public.my_player_ids() from public;
grant execute on function public.my_player_ids() to authenticated;

drop policy if exists "Enable read access for all users" on public.signups_events;
create policy "read own signups_events or admin"
  on public.signups_events
  for select
  to authenticated
  using (
    public.is_admin()
    or player_id in (select public.my_player_ids())
  );

commit;
