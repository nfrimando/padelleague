-- Stats for the /players "trading cards", one compact row per player, computed
-- in the DB so the page needs a single small request (no names: identity is
-- applied client-side per the privacy rule in src/lib/playerPrivacy.ts).
--
-- Results use completed matches only. Ratings come from the
-- player_rating_events ledger in the CLAUDE.md order
-- (occurred_at desc nulls last, created_at desc).
create or replace function public.get_player_cards()
returns table (
  player_id bigint,
  matches_completed int,
  wins int,
  losses int,
  first_match_date date,
  last_match_date date,
  form text,               -- last 5 results, newest first: 'W' / 'L' / '-' (no winner)
  streak int,              -- +n = n wins in a row, -n = n losses in a row
  spark numeric[],         -- last 12 ledger ratings, oldest -> newest
  latest_rating numeric,
  rating_30d_delta numeric, -- null when unchanged or no history
  top_partner_id bigint,
  top_partner_matches int
)
language sql
stable
set search_path to 'public'
as $$
  with appearances as (
    select mt.player_1_id as player_id, mt.player_2_id as partner_id, mt.team_number,
           m.match_id, m.date_local, m.time_local, m.winner_team
    from match_teams mt
    join matches m on m.match_id = mt.match_id
    where m.status = 'completed' and mt.player_1_id is not null
    union all
    select mt.player_2_id, mt.player_1_id, mt.team_number,
           m.match_id, m.date_local, m.time_local, m.winner_team
    from match_teams mt
    join matches m on m.match_id = mt.match_id
    where m.status = 'completed' and mt.player_2_id is not null
  ),
  results as (
    select
      a.player_id,
      a.partner_id,
      a.date_local,
      case
        when a.winner_team is null then null
        when a.winner_team = a.team_number then 'W'
        else 'L'
      end as res,
      row_number() over (
        partition by a.player_id
        order by a.date_local desc nulls last, a.time_local desc nulls last, a.match_id desc
      ) as rn
    from appearances a
  ),
  agg as (
    select
      r.player_id,
      count(*)::int as matches_completed,
      count(*) filter (where r.res = 'W')::int as wins,
      count(*) filter (where r.res = 'L')::int as losses,
      min(r.date_local) as first_match_date,
      max(r.date_local) as last_match_date,
      string_agg(coalesce(r.res, '-'), '' order by r.rn) filter (where r.rn <= 5) as form
    from results r
    group by r.player_id
  ),
  streaks as (
    select
      f.player_id,
      case f.res
        when 'W' then 1
        when 'L' then -1
        else 0
      end
      * coalesce(
          (select min(r.rn) - 1 from results r
            where r.player_id = f.player_id and r.res is distinct from f.res),
          (select count(*) from results r where r.player_id = f.player_id)
        )::int as streak
    from results f
    where f.rn = 1
  ),
  partners as (
    select r.player_id, r.partner_id, count(*) as n, max(r.date_local) as last_played
    from results r
    where r.partner_id is not null
    group by r.player_id, r.partner_id
  ),
  top_partner as (
    select distinct on (p.player_id) p.player_id, p.partner_id, p.n
    from partners p
    order by p.player_id, p.n desc, p.last_played desc nulls last
  ),
  ledger as (
    select
      e.player_id,
      e.rating_after,
      e.occurred_at,
      row_number() over (
        partition by e.player_id
        order by e.occurred_at desc nulls last, e.created_at desc
      ) as rn
    from player_rating_events e
    where e.rating_after is not null
  ),
  spark as (
    select l.player_id, array_agg(round(l.rating_after::numeric, 2) order by l.rn desc) as spark
    from ledger l
    where l.rn <= 12
    group by l.player_id
  ),
  latest as (
    select l.player_id, l.rating_after from ledger l where l.rn = 1
  ),
  -- Rating as of 30 days ago: the newest event at or before then (the
  -- initial_rating event, with null occurred_at, is the fallback origin).
  past as (
    select distinct on (l.player_id) l.player_id, l.rating_after
    from ledger l
    where l.occurred_at is null or l.occurred_at <= now() - interval '30 days'
    order by l.player_id, l.rn
  )
  select
    p.player_id::bigint,
    coalesce(a.matches_completed, 0),
    coalesce(a.wins, 0),
    coalesce(a.losses, 0),
    a.first_match_date,
    a.last_match_date,
    a.form,
    coalesce(s.streak, 0),
    sp.spark,
    round(lt.rating_after::numeric, 3), -- display only; full precision lives in the ledger
    nullif(round((lt.rating_after - pa.rating_after)::numeric, 2), 0),
    tp.partner_id::bigint,
    tp.n::int
  from players p
  left join agg a on a.player_id = p.player_id
  left join streaks s on s.player_id = p.player_id
  left join spark sp on sp.player_id = p.player_id
  left join latest lt on lt.player_id = p.player_id
  left join past pa on pa.player_id = p.player_id
  left join top_partner tp on tp.player_id = p.player_id;
$$;

grant execute on function public.get_player_cards() to anon, authenticated, service_role;
