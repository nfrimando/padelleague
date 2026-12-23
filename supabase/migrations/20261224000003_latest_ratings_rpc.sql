-- Latest ledger rating per player in one row each. Replaces client-side
-- "fetch every ledger row and keep the first per player", which silently
-- truncates at the API's 1000-row cap once many players are requested
-- (3,259 ledger rows as of 2026-12-24). Ordering matches the rating
-- resolution rule in CLAUDE.md: occurred_at desc, then created_at desc.
create or replace function public.get_latest_ratings(p_ids bigint[])
returns table (player_id bigint, rating_after numeric)
language sql
stable
set search_path to 'public'
as $$
  select distinct on (e.player_id)
    e.player_id::bigint,
    e.rating_after::numeric
  from public.player_rating_events e
  where e.player_id = any(p_ids)
  order by e.player_id, e.occurred_at desc nulls last, e.created_at desc;
$$;

grant execute on function public.get_latest_ratings(bigint[]) to anon, authenticated, service_role;
