-- Venue type vs access, and approximate locations for homes.
--
-- `venue_type` says what the place is; `access` says who can play. They used to
-- overlap ("Private club"). Both become fixed lists. New access values:
-- Residents (condo / village amenity) and Guests (resort, hotel, rental).
--
-- Private homes, rentals (Airbnb-style) and residential courts point at where
-- people live, and anon can read `venues` directly, so the database itself
-- keeps only an approximate pin (2 decimals, about 1 km) and no Google place or
-- booking link for those types.
--
-- Expand step: the legacy 'Private club' type stays allowed until the code that
-- offers it is gone from prod. Contract later: drop it from the check.
-- Apply by hand (never `db push`).

begin;

-- ─── Data: split "Private club" into type + access ─────────────────────────
update public.venues set venue_type = 'Club'
  where venue_type = 'Private club' and venue_id in ('acc', 'manila-polo');

update public.venues set venue_type = 'Residential', access = 'Residents'
  where venue_id = 'green-leaf-residences';

update public.venues set venue_type = 'Institution'
  where venue_id = 'unilab';

update public.venues set venue_type = 'Rental', access = 'Guests'
  where venue_id = '2-br-entire-farm-w-pool-and-padel-court-in-lian';

-- ─── Fixed lists ────────────────────────────────────────────────────────────
alter table public.venues drop constraint if exists venues_venue_type_check;
alter table public.venues add constraint venues_venue_type_check check (
  venue_type is null or venue_type in (
    'Club', 'Resort', 'Multi-sport', 'Public court',
    'Residential', 'Rental', 'Private home', 'Institution',
    'Private club' -- legacy, contract later
  )
);

alter table public.venues drop constraint if exists venues_access_check;
alter table public.venues add constraint venues_access_check check (
  access is null or access in ('Public', 'Members', 'Residents', 'Guests', 'Private', 'Unknown')
);

-- ─── Homes keep only an approximate location ────────────────────────────────
create or replace function public.venues_protect_homes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.venue_type in ('Residential', 'Rental', 'Private home') then
    new.latitude := round(new.latitude, 2);
    new.longitude := round(new.longitude, 2);
    new.google_place_id := null;
    new.booking_url := null;
  end if;
  return new;
end;
$$;

drop trigger if exists venues_protect_homes on public.venues;
create trigger venues_protect_homes
  before insert or update on public.venues
  for each row execute function public.venues_protect_homes();

-- Apply it to rows that already have one of those types.
update public.venues set latitude = latitude
  where venue_type in ('Residential', 'Rental', 'Private home');

comment on column public.venues.venue_type is
  'What the place is: Club, Resort, Multi-sport, Public court, Residential, Rental, Private home, Institution. Residential/Rental/Private home keep only an approximate pin (trigger venues_protect_homes).';
comment on column public.venues.access is
  'Who can play: Public, Members, Residents, Guests, Private, Unknown.';

commit;
