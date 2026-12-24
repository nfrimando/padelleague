-- /join redesign (expand only; safe before the code deploys).
--
-- 1. Applications sent for someone else record who sent them.
-- 2. search_league_players(q): applicants (often not signed in) pick the members they've
--    played with, and the form warns when the name they type matches an unclaimed profile.
--    It matches real names and nicknames but returns only the nickname and "First L.",
--    never a full name or an email. 3+ characters, at most 8 rows.

alter table public.signups_players
  add column if not exists submitted_by_player_id bigint references public.players(player_id) on delete set null,
  add column if not exists submitted_by_name text;

create or replace function public.search_league_players(q text)
returns table (
  player_id   bigint,
  nickname    text,
  short_name  text,
  claimable   boolean,
  has_account boolean
)
language sql
stable
security definer
set search_path to 'public'
as $$
  with needle as (
    select lower(btrim(coalesce(q, ''))) as n
  ),
  hits as (
    select
      p.player_id,
      p.nickname,
      p.name,
      p.email,
      -- Prefix matches on any word rank above substring matches.
      case
        when lower(p.nickname) = (select n from needle) or lower(p.name) = (select n from needle) then 0
        when lower(p.nickname) like (select n from needle) || '%'
          or lower(p.name) like (select n from needle) || '%'
          or lower(p.name) like '% ' || (select n from needle) || '%' then 1
        else 2
      end as rank
    from public.players p
    where length((select n from needle)) >= 3
      and p.is_profile_complete = true
      and (
        lower(p.name) like '%' || (select n from needle) || '%'
        or lower(p.nickname) like '%' || (select n from needle) || '%'
      )
  )
  select
    h.player_id::bigint,
    coalesce(nullif(btrim(h.nickname), ''), split_part(btrim(h.name), ' ', 1))::text,
    (
      case
        when position(' ' in btrim(h.name)) = 0 then btrim(h.name)
        else split_part(btrim(h.name), ' ', 1) || ' '
          || upper(left(regexp_replace(btrim(h.name), '^.* ', ''), 1)) || '.'
      end
    )::text,
    (h.email is null),
    (h.email is not null)
  from hits h
  order by h.rank, h.nickname
  limit 8;
$$;

revoke all on function public.search_league_players(text) from public;
grant execute on function public.search_league_players(text) to anon, authenticated;
