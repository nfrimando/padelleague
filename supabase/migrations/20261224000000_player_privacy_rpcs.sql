-- Privacy lockdown, step 1 (expand). Additive: nothing existing breaks.
--
-- Rule: only signed-in members (auth email linked to a players row) and admins
-- see players' real names, photos and contact details. Everyone else sees
-- nicknames only. The contract step (a later migration) removes direct anon /
-- authenticated SELECT on those columns; these functions are the replacement.

-- Is the caller a league member (or an admin)?
create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select public.is_admin()
    or exists (
      select 1
      from public.players p
      where lower(p.email) = lower(auth.jwt() ->> 'email')
        and coalesce(auth.jwt() ->> 'email', '') <> ''
    );
$$;

-- Identity details for every player, members only (zero rows otherwise).
create or replace function public.get_player_directory()
returns table (
  player_id bigint,
  name text,
  nickname text,
  image_link text,
  country text,
  preferred_side text,
  phone_country_code text,
  phone_number text
)
language sql
stable
security definer
set search_path to 'public'
as $$
  select
    p.player_id::bigint,
    p.name::text,
    p.nickname::text,
    p.image_link::text,
    p.country::text,
    p.preferred_side::text,
    p.phone_country_code::text,
    p.phone_number::text
  from public.players p
  where public.is_member();
$$;

-- The caller's own players row (matched by auth email), or no row.
create or replace function public.get_my_player()
returns setof public.players
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.*
  from public.players p
  where coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(p.email) = lower(auth.jwt() ->> 'email')
  limit 1;
$$;

-- Mask names/photos for non-members in RPCs that return player identity.
create or replace function public.get_predictor_leaderboard()
returns table(player_id integer, name text, nickname text, image_link text, points numeric)
language sql
stable
security definer
set search_path to 'public'
as $$
  with viewer as (select public.is_member() as ok)
  select
    pl.player_id,
    case when (select ok from viewer) then pl.name else pl.nickname end as name,
    pl.nickname,
    case when (select ok from viewer) then pl.image_link end as image_link,
    round(sum(pr.points_awarded)::numeric, 2) as points
  from prediction_results pr
  join predictions pred on pred.id = pr.user_pick_id
  join players pl on pl.player_id = pred.player_id
  where pred.player_id is not null
  group by pl.player_id, pl.name, pl.nickname, pl.image_link
  order by points desc
  limit 20;
$$;

revoke all on function public.get_player_directory() from public;
revoke all on function public.get_my_player() from public;
grant execute on function public.is_member() to anon, authenticated;
grant execute on function public.get_player_directory() to anon, authenticated;
grant execute on function public.get_my_player() to authenticated;

-- get_similar_players read players.name/image_link as the caller (invoker), which
-- the contract step will forbid. Run as definer and mask for non-members.
create or replace function public.get_similar_players(p_player_id integer, p_window integer default 15)
returns table(player_id integer, name text, nickname text, image_link text, latest_rating numeric, last_match_date text, rank integer, is_current_player boolean)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with viewer as (select public.is_member() as ok),
  latest_v3 as (
    select distinct on (mpr.player_id)
      mpr.player_id,
      mpr.rating_post as latest_rating,
      m.date_local as last_match_date
    from match_player_ratings mpr
    join matches m on m.match_id = mpr.match_id
    where mpr.formula_name in ('v3', 'v2')
    order by mpr.player_id, m.date_local desc nulls last, m.time_local desc nulls last, mpr.formula_name desc
  ),
  player_ratings as (
    select
      p.player_id::integer,
      (case when (select ok from viewer) then p.name else p.nickname end)::text as name,
      p.nickname::text,
      (case when (select ok from viewer) then p.image_link end)::text as image_link,
      coalesce(lr.latest_rating, p.initial_rating)::numeric as latest_rating,
      lr.last_match_date::text
    from players p
    left join latest_v3 lr on lr.player_id = p.player_id
    where coalesce(lr.latest_rating, p.initial_rating) is not null
  ),
  ranked as (
    select *, row_number() over (order by latest_rating desc)::integer as rank
    from player_ratings
  ),
  current_rank as (select rank from ranked where player_id = p_player_id)
  select r.player_id, r.name, r.nickname, r.image_link, r.latest_rating, r.last_match_date, r.rank,
    (r.player_id = p_player_id) as is_current_player
  from ranked r
  cross join current_rank cr
  where r.rank between greatest(1, cr.rank - p_window) and cr.rank + p_window
  order by r.rank;
$function$;
