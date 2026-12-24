-- Expand: link players to sign-ins by auth user id, not only by email (2026-12-24, user).
--
-- players.auth_user_id follows players.email: whenever a player's email is set or changed,
-- it points at the sign-in with that email (or null). When a sign-in is created it links the
-- player with its email; when a sign-in's email changes (e.g. a changed Google address), the
-- linked player's email follows, so emails and the link stay right.
--
-- Matching (is_member, get_my_player, my_player_ids, and the server helper
-- findPlayerForUser) prefers auth_user_id = auth.uid() and falls back to the email for rows
-- not linked yet. Contract later: drop the email fallback.
--
-- Privacy: anon/authenticated have column grants only on players, so this column is not
-- readable from the browser.

alter table public.players
  add column if not exists auth_user_id uuid unique references auth.users (id) on delete set null;

update public.players p
set auth_user_id = u.id
from auth.users u
where p.auth_user_id is null
  and p.email is not null
  and lower(u.email) = lower(p.email);

-- players side: the link follows the email.
create or replace function public.players_link_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
begin
  if tg_op = 'INSERT' or new.email is distinct from old.email then
    if new.email is null or btrim(new.email) = '' then
      new.auth_user_id := null;
    else
      select u.id into v_uid from auth.users u where lower(u.email) = lower(new.email) limit 1;
      if v_uid is not null then
        -- One sign-in, one player: release it from any other row first.
        update public.players set auth_user_id = null
        where auth_user_id = v_uid and player_id <> new.player_id;
      end if;
      new.auth_user_id := v_uid;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists players_link_auth_user on public.players;
create trigger players_link_auth_user
  before insert or update of email on public.players
  for each row execute function public.players_link_auth_user();

-- auth side: a new sign-in links its player; an email change carries over to the player.
-- Never blocks a sign-up or sign-in: any error only raises a warning.
create or replace function public.auth_user_link_player()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    if tg_op = 'INSERT' then
      if new.email is not null then
        update public.players set auth_user_id = new.id
        where auth_user_id is null and email is not null and lower(email) = lower(new.email);
      end if;
    elsif new.email is distinct from old.email and new.email is not null then
      update public.players set email = lower(new.email) where auth_user_id = new.id;
    end if;
  exception when others then
    raise warning 'auth_user_link_player: %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists auth_user_link_player on auth.users;
create trigger auth_user_link_player
  after insert or update of email on auth.users
  for each row execute function public.auth_user_link_player();

-- Matchers: id first, email for rows not linked yet.
create or replace function public.get_my_player()
returns setof public.players
language sql
stable
security definer
set search_path = public
as $$
  select p.*
  from public.players p
  where (auth.uid() is not null and p.auth_user_id = auth.uid())
     or (p.auth_user_id is null
         and coalesce(auth.jwt() ->> 'email', '') <> ''
         and lower(p.email) = lower(auth.jwt() ->> 'email'))
  order by (p.auth_user_id is not null) desc
  limit 1;
$$;

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_admin()
    or exists (
      select 1
      from public.players p
      where (auth.uid() is not null and p.auth_user_id = auth.uid())
         or (p.auth_user_id is null
             and coalesce(auth.jwt() ->> 'email', '') <> ''
             and lower(p.email) = lower(auth.jwt() ->> 'email'))
    );
$$;

create or replace function public.my_player_ids()
returns setof bigint
language sql
stable
security definer
set search_path = public
as $$
  select p.player_id::bigint
  from public.players p
  where (auth.uid() is not null and p.auth_user_id = auth.uid())
     or (p.auth_user_id is null
         and coalesce(auth.jwt() ->> 'email', '') <> ''
         and lower(p.email) = lower(auth.jwt() ->> 'email'))
  union
  select pc.player_id::bigint
  from public.player_claims pc
  where coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(pc.claimed_by_email) = lower(auth.jwt() ->> 'email')
    and pc.status in ('pending', 'approved')
    and pc.player_id is not null;
$$;
