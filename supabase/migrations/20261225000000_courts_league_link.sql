-- Link league matches to the court map (expand step, prod-safe).
--
-- matches.venue stays the free-text label the admin tabs write. A trigger resolves it to
-- matches.venue_id (venues.name or any venues.aliases, case/whitespace-insensitive), so
-- the admin match tabs keep working unchanged. Unknown labels stay unlinked (venue_id
-- null) and can be linked later in Admin > Courts > Match venues (adds an alias).
--
-- Data decisions (user, 2026-12-24):
--   * "Play Padel" was the legacy label for Play Padel Greenfield: relabel the matches.
--   * "Play Padel Pavilion" is a separate site one block from Greenfield: its own venue.
--   * "Unilab" is a private court: its own venue, access = 'Private'.
--   * The single "Prosmash" match (2026-11-02) is Prosmash Makati: relabel it.
--   * Informal labels used in match data become aliases of their venue.

BEGIN;

-- ─── Column ───────────────────────────────────────────────────────────────────

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS venue_id text
  REFERENCES public.venues(venue_id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS matches_venue_id_idx ON public.matches(venue_id);

COMMENT ON COLUMN public.matches.venue_id IS
  'Court-map venue for this match. Set by trigger from matches.venue (name or alias); may be set explicitly.';

-- ─── Resolver ─────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.normalize_venue_label(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT nullif(regexp_replace(lower(btrim(coalesce(p, ''))), '\s+', ' ', 'g'), '')
$$;

CREATE OR REPLACE FUNCTION public.resolve_venue_id(p_label text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT v.venue_id
  FROM venues v
  WHERE normalize_venue_label(p_label) IS NOT NULL
    AND (
      normalize_venue_label(v.name) = normalize_venue_label(p_label)
      OR EXISTS (
        SELECT 1 FROM unnest(v.aliases) a
        WHERE normalize_venue_label(a) = normalize_venue_label(p_label)
      )
    )
  -- An exact name match wins over an alias match.
  ORDER BY (normalize_venue_label(v.name) = normalize_venue_label(p_label)) DESC, v.venue_id
  LIMIT 1
$$;

-- ─── Trigger ──────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.matches_set_venue_id()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.venue_id IS NULL THEN
      NEW.venue_id := resolve_venue_id(NEW.venue);
    END IF;
  -- The label changed and venue_id wasn't set explicitly in the same write: re-resolve.
  ELSIF NEW.venue IS DISTINCT FROM OLD.venue AND NEW.venue_id IS NOT DISTINCT FROM OLD.venue_id THEN
    NEW.venue_id := resolve_venue_id(NEW.venue);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS matches_set_venue_id ON public.matches;
CREATE TRIGGER matches_set_venue_id
  BEFORE INSERT OR UPDATE OF venue, venue_id ON public.matches
  FOR EACH ROW EXECUTE FUNCTION public.matches_set_venue_id();

-- ─── Venues missing from the map ──────────────────────────────────────────────
-- Only what we know. Coordinates, dates and court counts are filled in later.

INSERT INTO public.venues (venue_id, name, status, city, province, region, venue_type, access, operator, notes)
VALUES
  ('play-pavilion', 'Play Padel Pavilion', 'Open', 'Mandaluyong', 'Metro Manila', 'NCR', 'Club', 'Public', 'Play Padel',
   'Added from league match data (2026-12-24). Separate site about one block from Play Padel Greenfield.'),
  ('unilab', 'Unilab', 'Open', NULL, NULL, NULL, 'Private club', 'Private', NULL,
   'Added from league match data (2026-12-24). Private court.')
ON CONFLICT (venue_id) DO NOTHING;

-- ─── Aliases for informal labels in match data ────────────────────────────────

UPDATE public.venues v
SET aliases = v.aliases || ARRAY[x.alias]
FROM (VALUES
  ('mpc-bgc', 'MPC BGC'),
  ('acc', 'ACC'),
  ('warehouse71', 'Warehouse 71'),
  ('arcovia', 'MPC Arcovia'),
  ('palm-beach', 'Palm Beach'),
  ('play-greenfield', 'Play Padel')
) AS x(venue_id, alias)
WHERE v.venue_id = x.venue_id
  AND NOT EXISTS (
    SELECT 1 FROM unnest(v.aliases) a WHERE normalize_venue_label(a) = normalize_venue_label(x.alias)
  );

-- ─── Relabel + backfill (without bumping matches.updated_at) ─────────────────

ALTER TABLE public.matches DISABLE TRIGGER set_matches_updated_at;

UPDATE public.matches SET venue = 'Play Padel Greenfield' WHERE venue = 'Play Padel';
UPDATE public.matches SET venue = 'Prosmash Makati' WHERE venue = 'Prosmash';

UPDATE public.matches
SET venue_id = resolve_venue_id(venue)
WHERE venue IS NOT NULL
  AND venue_id IS DISTINCT FROM resolve_venue_id(venue);

ALTER TABLE public.matches ENABLE TRIGGER set_matches_updated_at;

-- ─── League stats per venue ───────────────────────────────────────────────────
-- Counts only; no player identity (ids are overlaid client-side per the privacy rule).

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
    SELECT match_id, venue_id, status, date_local
    FROM matches
    WHERE venue_id IS NOT NULL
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

-- Every player's completed record at one venue, best first.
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
  WHERE m.venue_id = p_venue_id
    AND m.status = 'completed'
    AND x.pid IS NOT NULL
  GROUP BY x.pid
  ORDER BY 3 DESC, 2 DESC, 5 DESC NULLS LAST, 1
$$;

GRANT EXECUTE ON FUNCTION public.resolve_venue_id(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_venue_league_stats() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_venue_league_players(text) TO anon, authenticated;

COMMIT;
