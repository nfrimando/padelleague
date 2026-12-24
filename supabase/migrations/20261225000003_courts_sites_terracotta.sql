-- Club sites + Terracotta courts (expand step, prod-safe).
--
-- A club can have more than one site: a second location far enough away to need its own
-- coordinates (user decision 2026-12-24: Play Padel Pavilion is a site of the Mandaluyong
-- club, Play Padel Greenfield). A site is a venues row with parent_venue_id set:
--   * it keeps its own coordinates, courts and matches (matches.venue_id stays per site),
--   * the site shows one tile and one page for the whole club, and a pin per site on the map,
--   * league stats for a club include its sites (get_venue_league_stats / _players below).
-- Only one level: a site can't have sites, and a club with sites can't become a site.

BEGIN;

-- ─── Sites ────────────────────────────────────────────────────────────────────

ALTER TABLE public.venues
  ADD COLUMN IF NOT EXISTS parent_venue_id text
    REFERENCES public.venues(venue_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS site_label text
    CHECK (site_label IS NULL OR (btrim(site_label) <> '' AND length(site_label) <= 40));

ALTER TABLE public.venues DROP CONSTRAINT IF EXISTS venues_parent_not_self;
ALTER TABLE public.venues ADD CONSTRAINT venues_parent_not_self
  CHECK (parent_venue_id IS NULL OR parent_venue_id <> venue_id);

CREATE INDEX IF NOT EXISTS venues_parent_venue_id_idx ON public.venues(parent_venue_id);

COMMENT ON COLUMN public.venues.parent_venue_id IS
  'Set when this row is a site of another club (its own location). One level only.';
COMMENT ON COLUMN public.venues.site_label IS
  'Short name of this location within its club, e.g. "Pavilion". Shown when the club has sites.';

CREATE OR REPLACE FUNCTION public.venues_check_site_depth()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.parent_venue_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM venues WHERE venue_id = NEW.parent_venue_id AND parent_venue_id IS NOT NULL) THEN
      RAISE EXCEPTION 'A site can''t have sites (% is itself a site)', NEW.parent_venue_id;
    END IF;
    IF EXISTS (SELECT 1 FROM venues WHERE parent_venue_id = NEW.venue_id) THEN
      RAISE EXCEPTION '% has sites of its own, so it can''t become a site', NEW.venue_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS venues_check_site_depth ON public.venues;
CREATE TRIGGER venues_check_site_depth
  BEFORE INSERT OR UPDATE OF parent_venue_id ON public.venues
  FOR EACH ROW EXECUTE FUNCTION public.venues_check_site_depth();

GRANT SELECT (parent_venue_id, site_label) ON public.venues TO anon, authenticated;

-- Play Padel Pavilion is a site of the Mandaluyong club (Play Padel Greenfield). The aliases
-- on Pavilion that named the parent club are dropped: the link now says that, and an alias
-- equal to another venue's name only makes label matching ambiguous.
UPDATE public.venues SET site_label = 'Greenfield' WHERE venue_id = 'play-greenfield' AND site_label IS NULL;
UPDATE public.venues
SET parent_venue_id = 'play-greenfield',
    site_label = coalesce(site_label, 'Pavilion'),
    aliases = array_remove(array_remove(aliases, 'Play Padel Greenfield'), 'Play Padel Mandaluyong')
WHERE venue_id = 'play-pavilion';

-- ─── Terracotta ───────────────────────────────────────────────────────────────

ALTER TABLE public.courts DROP CONSTRAINT IF EXISTS courts_surface_color_check;
ALTER TABLE public.courts ADD CONSTRAINT courts_surface_color_check
  CHECK (surface_color IN ('Blue','Green','Pink','Red','Grey','Purple','Orange','Terracotta','Black','Other'));

-- ─── League stats roll up to the club ─────────────────────────────────────────
-- One row per venue (club or site). A club's row counts its own matches plus its sites';
-- a site's row counts only its own. Distinct players are counted per row, not summed.

CREATE OR REPLACE FUNCTION public.get_venue_league_stats()
RETURNS TABLE (
  venue_id text,
  matches_completed int,
  matches_upcoming int,
  first_match_date date,
  last_match_date date,
  players int,
  sets int,
  games int,
  bagels int
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH m AS (
    SELECT mm.match_id, k.venue_id, mm.status, mm.date_local
    FROM matches mm
    JOIN venues v ON v.venue_id = mm.venue_id
    CROSS JOIN LATERAL (VALUES (v.venue_id), (v.parent_venue_id)) AS k(venue_id)
    WHERE k.venue_id IS NOT NULL
  ),
  done AS (
    SELECT * FROM m WHERE status = 'completed'
  ),
  counts AS (
    SELECT
      m.venue_id,
      count(*) FILTER (WHERE m.status = 'completed') AS n_done,
      count(*) FILTER (
        WHERE m.status = 'scheduled' AND m.date_local >= (now() AT TIME ZONE 'Asia/Manila')::date
      ) AS n_up,
      min(m.date_local) FILTER (WHERE m.status = 'completed') AS first_d,
      max(m.date_local) FILTER (WHERE m.status = 'completed') AS last_d
    FROM m
    GROUP BY m.venue_id
  ),
  pl AS (
    SELECT d.venue_id, count(DISTINCT x.pid) AS n
    FROM done d
    JOIN match_teams mt ON mt.match_id = d.match_id
    CROSS JOIN LATERAL (VALUES (mt.player_1_id), (mt.player_2_id)) AS x(pid)
    WHERE x.pid IS NOT NULL
    GROUP BY d.venue_id
  ),
  st AS (
    SELECT
      d.venue_id,
      count(*) AS n_sets,
      sum(coalesce(ms.team_1_games, 0) + coalesce(ms.team_2_games, 0)) AS n_games,
      count(*) FILTER (
        WHERE (ms.team_1_games = 6 AND ms.team_2_games = 0) OR (ms.team_1_games = 0 AND ms.team_2_games = 6)
      ) AS n_bagels
    FROM done d
    JOIN match_sets ms ON ms.match_id = d.match_id
    GROUP BY d.venue_id
  )
  SELECT
    c.venue_id,
    c.n_done::int,
    c.n_up::int,
    c.first_d,
    c.last_d,
    coalesce(pl.n, 0)::int,
    coalesce(st.n_sets, 0)::int,
    coalesce(st.n_games, 0)::int,
    coalesce(st.n_bagels, 0)::int
  FROM counts c
  LEFT JOIN pl ON pl.venue_id = c.venue_id
  LEFT JOIN st ON st.venue_id = c.venue_id
$$;

-- Every player's completed record at a venue and its sites, best first.
CREATE OR REPLACE FUNCTION public.get_venue_league_players(p_venue_id text)
RETURNS TABLE (
  player_id bigint,
  matches int,
  wins int,
  losses int,
  last_match_date date
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    x.pid::bigint,
    count(*)::int,
    count(*) FILTER (WHERE m.winner_team = mt.team_number)::int,
    count(*) FILTER (WHERE m.winner_team IS NOT NULL AND m.winner_team <> mt.team_number)::int,
    max(m.date_local)
  FROM matches m
  JOIN match_teams mt ON mt.match_id = m.match_id
  CROSS JOIN LATERAL (VALUES (mt.player_1_id), (mt.player_2_id)) AS x(pid)
  WHERE m.venue_id IN (
      SELECT v.venue_id FROM venues v WHERE v.venue_id = p_venue_id OR v.parent_venue_id = p_venue_id
    )
    AND m.status = 'completed'
    AND x.pid IS NOT NULL
  GROUP BY x.pid
  ORDER BY 3 DESC, 2 DESC, 5 DESC NULLS LAST, 1
$$;

COMMIT;
