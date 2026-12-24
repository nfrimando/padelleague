-- Member-made matches with opponent confirmation (maker–checker).
--
-- Members create matches they play in (matches.created_by_player_id; null = made by an admin) and
-- post scores. A posted score is a claim in match_reports: the match stays 'scheduled' until an
-- opponent (or an admin) confirms it, which records the result through the normal path (sets,
-- ratings, ledger). Every write goes through server routes with the service client.

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS created_by_player_id bigint
    REFERENCES public.players(player_id) ON DELETE SET NULL;

COMMENT ON COLUMN public.matches.created_by_player_id IS
  'The member who created this match from the site; null when an admin created it.';

CREATE TABLE IF NOT EXISTS public.match_reports (
  id                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id              bigint NOT NULL REFERENCES public.matches(match_id) ON DELETE CASCADE,
  sets                  jsonb NOT NULL,
  reported_by_player_id bigint REFERENCES public.players(player_id) ON DELETE SET NULL,
  reported_team         smallint NOT NULL CHECK (reported_team IN (1, 2)),
  status                text NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'confirmed', 'disputed', 'withdrawn')),
  reviewed_by_player_id bigint REFERENCES public.players(player_id) ON DELETE SET NULL,
  reviewed_by_admin     uuid,
  reviewed_at           timestamptz,
  dispute_note          text,
  created_at            timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.match_reports IS
  'A score posted by a member, awaiting an opponent or admin to confirm it. sets = [{team1Games, team2Games}]. '
  'Open = pending or disputed (at most one per match); confirmed when the result was recorded; withdrawn when replaced, rejected or the match was cancelled.';

CREATE UNIQUE INDEX IF NOT EXISTS match_reports_one_open_per_match
  ON public.match_reports (match_id)
  WHERE status IN ('pending', 'disputed');

CREATE INDEX IF NOT EXISTS match_reports_match_id_idx ON public.match_reports (match_id);

ALTER TABLE public.match_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read match_reports" ON public.match_reports;
CREATE POLICY "Public read match_reports" ON public.match_reports
  FOR SELECT TO anon, authenticated USING (true);

-- The score and its state are public (cards show "Unconfirmed"); who posted, who reviewed and the
-- dispute note are read through the server only.
REVOKE ALL ON public.match_reports FROM anon, authenticated;
GRANT SELECT (id, match_id, sets, reported_team, status, created_at)
  ON public.match_reports TO anon, authenticated;
