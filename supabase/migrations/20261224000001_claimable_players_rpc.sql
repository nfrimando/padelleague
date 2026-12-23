-- Privacy lockdown, step 1b (expand). Profile-claim flows (/register,
-- ProfileLinkingPanel) let a signed-in person who is not linked yet find their
-- own unclaimed profile by name. They cannot filter players by email or read
-- names directly once the contract step lands, so list claimable profiles here.
-- Signed-in users only; unclaimed (email is null) and complete profiles only.
create or replace function public.get_claimable_players()
returns table (player_id bigint, name text, nickname text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select p.player_id::bigint, p.name::text, p.nickname::text
  from public.players p
  where auth.uid() is not null
    and p.email is null
    and p.is_profile_complete = true
  order by p.name;
$$;

revoke all on function public.get_claimable_players() from public;
grant execute on function public.get_claimable_players() to authenticated;
