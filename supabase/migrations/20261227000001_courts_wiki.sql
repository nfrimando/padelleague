-- Court map as a wiki (expand only):
--   * venues.verified_at / verified_by   an admin checked the club. Verified clubs are locked for
--                                        community edits (enforced by the server route, the only
--                                        community write path); admins still edit them.
--   * venues.created_by                  who added the club (internal).
--   * venue_revisions                    every live edit (community and admin): before/after values,
--                                        so an admin can undo it. Server-only, like venue_submissions.
--
-- Privacy: only verified_at is readable by anon/authenticated. verified_by, created_by and
-- venue_revisions (user_id) are never granted.

BEGIN;

ALTER TABLE public.venues
  ADD COLUMN IF NOT EXISTS verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.venues.verified_at IS 'Set by an admin: the club is checked and locked for community edits.';
COMMENT ON COLUMN public.venues.verified_by IS 'INTERNAL. Admin who verified. Not granted to anon/authenticated.';
COMMENT ON COLUMN public.venues.created_by  IS 'INTERNAL. User who added the club. Not granted to anon/authenticated.';

GRANT SELECT (verified_at) ON public.venues TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.venue_revisions (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  venue_id     text NOT NULL REFERENCES public.venues(venue_id) ON DELETE CASCADE,
  user_id      uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  is_admin     boolean NOT NULL DEFAULT false,
  kind         text NOT NULL CHECK (kind IN ('create','edit','courts')),
  before       jsonb,
  after        jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  reverted_at  timestamptz,
  reverted_by  uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS venue_revisions_recent_idx ON public.venue_revisions(created_at DESC);
CREATE INDEX IF NOT EXISTS venue_revisions_user_idx   ON public.venue_revisions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS venue_revisions_venue_idx  ON public.venue_revisions(venue_id, created_at DESC);

REVOKE ALL ON public.venue_revisions FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.venue_revisions_id_seq FROM anon, authenticated;
ALTER TABLE public.venue_revisions ENABLE ROW LEVEL SECURITY;
-- No policies: only the service role reads or writes revisions.

COMMIT;
