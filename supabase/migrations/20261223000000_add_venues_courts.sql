-- Padel court map (/courts): venues, courts, past names, status history, public submissions.
--
-- These tables are independent of the league tables. Nothing here references or alters
-- players / matches / events. matches.venue (free text) is deliberately left alone.
--
-- PARTIAL DATES
-- Each date the workbook may only know partially is stored as a real `date` plus a
-- `*_precision` column:
--   'Exact'         2023-10-13 -> 2023-10-13
--   'Month'         2025-07    -> 2025-07-01   (day must be 1)
--   'Year'          2022       -> 2022-01-01   (must be 1 Jan)
--   'No later than' 2025-05-14 -> 2025-05-14   (happened on or before this day)
-- Date and precision are both set or both null. The UI must format by precision and
-- never show more than it says.
--
-- PUBLIC vs INTERNAL COLUMNS
-- RLS filters rows, not columns. Internal columns (venues.notes, venues.confidence,
-- courts.notes, venue_status_history.detail, plus bookkeeping columns) are hidden with
-- COLUMN-LEVEL GRANTS: we REVOKE ALL from anon/authenticated (Supabase grants them ALL on
-- new public tables by default) and then GRANT SELECT on an explicit list of public
-- columns. Consequences:
--   * GET /rest/v1/venues?select=notes  -> permission denied, for anon and signed-in users.
--   * select=* also fails for them; app queries must name their columns.
--   * A column added later is private until someone grants it (fails closed).
-- We chose this over a "public view" because a view in an exposed schema needs
-- security_invoker plus matching grants to avoid bypassing RLS. Column grants keep one
-- object per table, and RLS still applies on top.
--
-- venue_submissions: RLS on, NO policies, NO grants to anon/authenticated. Only the
-- server route (service role) inserts. Review happens in the Supabase dashboard.
--
-- IMPORT BOOKKEEPING
-- The import script (scripts/courts/import-courts.mjs) sets `imported_at` on every row it
-- writes. A trigger keeps `updated_at` current on every write. A row with
-- updated_at > imported_at (or imported_at null) was edited in the dashboard after the last
-- import, and the script refuses to overwrite it without --force.

BEGIN;

-- ─── Shared trigger: updated_at + import stamp ───────────────────────────────

CREATE OR REPLACE FUNCTION public.courts_map_touch()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  -- An import write changes imported_at (the script sends its run timestamp). Pin it to
  -- the same now() as updated_at so the two compare equal right after an import.
  IF TG_OP = 'INSERT' THEN
    IF NEW.imported_at IS NOT NULL THEN
      NEW.imported_at := now();
    END IF;
  ELSIF NEW.imported_at IS DISTINCT FROM OLD.imported_at THEN
    NEW.imported_at := now();
  END IF;
  RETURN NEW;
END;
$$;

-- ─── venues ───────────────────────────────────────────────────────────────────

CREATE TABLE public.venues (
  venue_id          text PRIMARY KEY
                    CHECK (venue_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name              text NOT NULL CHECK (btrim(name) <> ''),
  status            text NOT NULL
                    CHECK (status IN ('Open','Unconfirmed','Planned','Temporarily closed','Closed')),
  city              text,
  province          text,
  region            text,
  confidence        text CHECK (confidence IN ('High','Medium','Low')),           -- internal
  opened_on         date,
  opened_precision  text CHECK (opened_precision IN ('Exact','Month','Year','No later than')),
  closed_on         date,
  closed_precision  text CHECK (closed_precision IN ('Exact','Month','Year','No later than')),
  venue_type        text,
  access            text,
  operator          text,
  aliases           text[] NOT NULL DEFAULT '{}',
  booking_url       text,
  latitude          numeric(9,6) CHECK (latitude  BETWEEN 4 AND 22),      -- PH bounding box
  longitude         numeric(9,6) CHECK (longitude BETWEEN 116 AND 127),
  google_place_id   text,
  last_checked      date,
  source_1          text,
  source_2          text,
  notes             text,                                                  -- internal
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  imported_at       timestamptz,

  CONSTRAINT venues_coords_both_or_neither
    CHECK ((latitude IS NULL) = (longitude IS NULL)),
  CONSTRAINT venues_opened_precision_pair
    CHECK ((opened_on IS NULL) = (opened_precision IS NULL)),
  CONSTRAINT venues_closed_precision_pair
    CHECK ((closed_on IS NULL) = (closed_precision IS NULL)),
  CONSTRAINT venues_opened_normalized CHECK (
    opened_on IS NULL
    OR (opened_precision = 'Month' AND extract(day FROM opened_on) = 1)
    OR (opened_precision = 'Year'  AND extract(day FROM opened_on) = 1 AND extract(month FROM opened_on) = 1)
    OR opened_precision IN ('Exact','No later than')
  ),
  CONSTRAINT venues_closed_normalized CHECK (
    closed_on IS NULL
    OR (closed_precision = 'Month' AND extract(day FROM closed_on) = 1)
    OR (closed_precision = 'Year'  AND extract(day FROM closed_on) = 1 AND extract(month FROM closed_on) = 1)
    OR closed_precision IN ('Exact','No later than')
  )
);

COMMENT ON COLUMN public.venues.venue_id   IS 'Permanent slug. Never changes, even on rename (enforced by trigger).';
COMMENT ON COLUMN public.venues.name       IS 'Current name. Past names live in venue_names.';
COMMENT ON COLUMN public.venues.notes      IS 'INTERNAL. Not granted to anon/authenticated.';
COMMENT ON COLUMN public.venues.confidence IS 'INTERNAL. Not granted to anon/authenticated.';

-- venue_id is permanent.
CREATE OR REPLACE FUNCTION public.venues_lock_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.venue_id IS DISTINCT FROM OLD.venue_id THEN
    RAISE EXCEPTION 'venue_id is permanent (tried % -> %). Rename by changing name instead.',
      OLD.venue_id, NEW.venue_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER venues_lock_id BEFORE UPDATE ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.venues_lock_id();
CREATE TRIGGER venues_touch BEFORE INSERT OR UPDATE ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.courts_map_touch();

-- ─── courts ───────────────────────────────────────────────────────────────────

CREATE TABLE public.courts (
  court_id          text PRIMARY KEY CHECK (btrim(court_id) <> ''),
  venue_id          text NOT NULL REFERENCES public.venues(venue_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  court_label       text,
  surface_color     text CHECK (surface_color IN ('Blue','Green','Pink','Red','Grey','Purple','Orange','Black','Other')),
  color_basis       text CHECK (color_basis IN ('Published','From court name','From photo','Seen in person')),
  cover             text CHECK (cover IN ('Indoor','Roofed','Outdoor','Unknown')),
  glass             text,
  status            text NOT NULL
                    CHECK (status IN ('Open','Unconfirmed','Planned','Temporarily closed','Closed')),
  added_on          date,
  added_precision   text CHECK (added_precision IN ('Exact','Month','Year','No later than')),
  removed_on        date,
  removed_precision text CHECK (removed_precision IN ('Exact','Month','Year','No later than')),
  notes             text,                                                  -- internal
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  imported_at       timestamptz,

  CONSTRAINT courts_color_basis_needs_color
    CHECK (color_basis IS NULL OR surface_color IS NOT NULL),
  CONSTRAINT courts_added_precision_pair
    CHECK ((added_on IS NULL) = (added_precision IS NULL)),
  CONSTRAINT courts_removed_precision_pair
    CHECK ((removed_on IS NULL) = (removed_precision IS NULL))
);

CREATE INDEX courts_venue_id_idx ON public.courts(venue_id);
COMMENT ON COLUMN public.courts.notes IS 'INTERNAL. Not granted to anon/authenticated.';

CREATE TRIGGER courts_touch BEFORE INSERT OR UPDATE ON public.courts
  FOR EACH ROW EXECUTE FUNCTION public.courts_map_touch();

-- ─── venue_names ──────────────────────────────────────────────────────────────

CREATE TABLE public.venue_names (
  id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  venue_id             text NOT NULL REFERENCES public.venues(venue_id) ON UPDATE RESTRICT ON DELETE CASCADE,
  name                 text NOT NULL CHECK (btrim(name) <> ''),
  used_from            date,
  used_from_precision  text CHECK (used_from_precision IN ('Exact','Month','Year','No later than')),
  used_until           date,
  used_until_precision text CHECK (used_until_precision IN ('Exact','Month','Year','No later than')),
  source               text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  imported_at          timestamptz,

  CONSTRAINT venue_names_unique UNIQUE (venue_id, name),
  CONSTRAINT venue_names_from_pair  CHECK ((used_from  IS NULL) = (used_from_precision  IS NULL)),
  CONSTRAINT venue_names_until_pair CHECK ((used_until IS NULL) = (used_until_precision IS NULL))
);

CREATE TRIGGER venue_names_touch BEFORE INSERT OR UPDATE ON public.venue_names
  FOR EACH ROW EXECUTE FUNCTION public.courts_map_touch();

-- ─── venue_status_history ─────────────────────────────────────────────────────

CREATE TABLE public.venue_status_history (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  venue_id        text NOT NULL REFERENCES public.venues(venue_id) ON UPDATE RESTRICT ON DELETE CASCADE,
  event           text NOT NULL CHECK (event IN (
                    'Built','Soft opened','Opened','Expanded','Reduced',
                    'Temporarily closed','Reopened','Closed','Renamed','Relocated')),
  event_date      date,
  date_precision  text CHECK (date_precision IN ('Exact','Month','Year','No later than')),
  detail          text,                                                    -- internal
  source          text,
  -- Stable key for rows that came from the workbook: "<venue_id>:<event>:<n>", n = 1st, 2nd…
  -- row for that venue+event in sheet order. Null for rows added in the dashboard.
  import_key      text UNIQUE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  imported_at     timestamptz,

  CONSTRAINT venue_status_history_precision_pair
    CHECK ((event_date IS NULL) = (date_precision IS NULL))
);

CREATE INDEX venue_status_history_venue_id_idx ON public.venue_status_history(venue_id);
COMMENT ON COLUMN public.venue_status_history.detail IS 'INTERNAL. Not granted to anon/authenticated.';

CREATE TRIGGER venue_status_history_touch BEFORE INSERT OR UPDATE ON public.venue_status_history
  FOR EACH ROW EXECUTE FUNCTION public.courts_map_touch();

-- ─── venue_submissions ────────────────────────────────────────────────────────

CREATE TABLE public.venue_submissions (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  submitted_at     timestamptz NOT NULL DEFAULT now(),
  venue_id         text REFERENCES public.venues(venue_id) ON UPDATE RESTRICT ON DELETE SET NULL,
  new_venue_name   text CHECK (new_venue_name IS NULL OR char_length(new_venue_name) <= 200),
  change_type      text NOT NULL
                   CHECK (change_type IN ('New venue','Closure','Court count','Court color','Dates','Other')),
  details          text NOT NULL CHECK (char_length(btrim(details)) BETWEEN 1 AND 4000),
  source_url       text CHECK (source_url IS NULL OR char_length(source_url) <= 1000),
  contact_private  text CHECK (contact_private IS NULL OR char_length(contact_private) <= 300),
  review_status    text NOT NULL DEFAULT 'New' CHECK (review_status IN ('New','Approved','Rejected')),
  ip_hash          text,   -- salted SHA-256 of the client IP, for rate limiting only

  CONSTRAINT venue_submissions_target
    CHECK (venue_id IS NOT NULL OR new_venue_name IS NOT NULL)
);

CREATE INDEX venue_submissions_rate_idx ON public.venue_submissions(ip_hash, submitted_at DESC);
CREATE INDEX venue_submissions_review_idx ON public.venue_submissions(review_status, submitted_at DESC);

-- ─── Privileges ───────────────────────────────────────────────────────────────

REVOKE ALL ON public.venues, public.courts, public.venue_names,
              public.venue_status_history, public.venue_submissions
  FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.venue_names_id_seq, public.venue_status_history_id_seq,
                       public.venue_submissions_id_seq
  FROM anon, authenticated;
REVOKE ALL ON FUNCTION public.courts_map_touch(), public.venues_lock_id() FROM PUBLIC, anon, authenticated;

GRANT SELECT (
  venue_id, name, status, city, province, region,
  opened_on, opened_precision, closed_on, closed_precision,
  venue_type, access, operator, aliases, booking_url,
  latitude, longitude, google_place_id, last_checked, source_1, source_2
) ON public.venues TO anon, authenticated;

GRANT SELECT (
  court_id, venue_id, court_label, surface_color, color_basis, cover, glass, status,
  added_on, added_precision, removed_on, removed_precision
) ON public.courts TO anon, authenticated;

GRANT SELECT (
  id, venue_id, name, used_from, used_from_precision, used_until, used_until_precision, source
) ON public.venue_names TO anon, authenticated;

GRANT SELECT (
  id, venue_id, event, event_date, date_precision, source
) ON public.venue_status_history TO anon, authenticated;

-- venue_submissions: intentionally no grants.

-- ─── RLS ──────────────────────────────────────────────────────────────────────

ALTER TABLE public.venues               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courts               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_names          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_submissions    ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read venues" ON public.venues
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read courts" ON public.courts
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read venue_names" ON public.venue_names
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Public read venue_status_history" ON public.venue_status_history
  FOR SELECT TO anon, authenticated USING (true);
-- venue_submissions: no policies => anon/authenticated can do nothing even if granted.

COMMIT;
