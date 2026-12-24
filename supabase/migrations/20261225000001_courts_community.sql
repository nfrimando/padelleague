-- Court map community features (expand only):
--   * venue_reviews       star rating + comment, one per signed-in user per venue; live at once,
--                         admins can hide. Written only through the server API (service role).
--   * venue_photos        user photos in the public `venue-photos` bucket; shown only once an
--                         admin approves them. Written only through the server API.
--   * venue_submissions   + proposed (structured field changes), user_id, reviewed_at.
--                         details becomes optional when a structured change is proposed.
--
-- Privacy: user_id is never granted to anon/authenticated. Reviews carry player_id (members)
-- so the client can apply the members-only identity rule; author_name is what non-members chose.

BEGIN;

-- ─── venue_reviews ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.venue_reviews (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  venue_id     text NOT NULL REFERENCES public.venues(venue_id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  player_id    bigint REFERENCES public.players(player_id) ON DELETE SET NULL,
  author_name  text NOT NULL CHECK (char_length(btrim(author_name)) BETWEEN 1 AND 60),
  rating       smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body         text CHECK (body IS NULL OR char_length(body) <= 1000),
  hidden       boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (venue_id, user_id)
);

CREATE INDEX IF NOT EXISTS venue_reviews_venue_idx ON public.venue_reviews(venue_id, created_at DESC);
CREATE INDEX IF NOT EXISTS venue_reviews_user_idx ON public.venue_reviews(user_id, updated_at DESC);

DROP TRIGGER IF EXISTS venue_reviews_touch ON public.venue_reviews;
CREATE TRIGGER venue_reviews_touch BEFORE UPDATE ON public.venue_reviews
  FOR EACH ROW EXECUTE FUNCTION moddatetime('updated_at');

-- ─── venue_photos ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.venue_photos (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  venue_id      text NOT NULL REFERENCES public.venues(venue_id) ON DELETE CASCADE,
  storage_path  text NOT NULL UNIQUE CHECK (storage_path ~ '^[a-z0-9-]+/[0-9a-f-]{36}\.(webp|jpg)$'),
  width         int CHECK (width IS NULL OR width BETWEEN 1 AND 8000),
  height        int CHECK (height IS NULL OR height BETWEEN 1 AND 8000),
  caption       text CHECK (caption IS NULL OR char_length(caption) <= 200),
  credit_name   text CHECK (credit_name IS NULL OR char_length(credit_name) <= 60),
  user_id       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  -- 'uploading' until the browser confirms the upload finished.
  status        text NOT NULL DEFAULT 'uploading'
                CHECK (status IN ('uploading','pending','approved','rejected')),
  is_cover      boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  reviewed_at   timestamptz,
  CONSTRAINT venue_photos_cover_is_approved CHECK (NOT is_cover OR status = 'approved')
);

CREATE INDEX IF NOT EXISTS venue_photos_venue_idx ON public.venue_photos(venue_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS venue_photos_user_idx ON public.venue_photos(user_id, created_at DESC);
-- At most one cover per venue.
CREATE UNIQUE INDEX IF NOT EXISTS venue_photos_one_cover ON public.venue_photos(venue_id) WHERE is_cover;

-- Public bucket: approved photos are served by URL. Pending files sit at random uuid paths and
-- are never listed (no storage.objects policies). Uploads use server-signed URLs only.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('venue-photos', 'venue-photos', true, 3145728, ARRAY['image/webp','image/jpeg'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ─── venue_submissions: structured suggestions ────────────────────────────────

ALTER TABLE public.venue_submissions
  ADD COLUMN IF NOT EXISTS proposed    jsonb CHECK (proposed IS NULL OR jsonb_typeof(proposed) = 'object'),
  ADD COLUMN IF NOT EXISTS user_id     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;

ALTER TABLE public.venue_submissions ALTER COLUMN details DROP NOT NULL;
ALTER TABLE public.venue_submissions DROP CONSTRAINT IF EXISTS venue_submissions_details_check;
ALTER TABLE public.venue_submissions ADD CONSTRAINT venue_submissions_details_check CHECK (
  (details IS NULL AND proposed IS NOT NULL)
  OR (details IS NOT NULL AND char_length(btrim(details)) BETWEEN 1 AND 4000)
);

CREATE INDEX IF NOT EXISTS venue_submissions_user_idx ON public.venue_submissions(user_id, submitted_at DESC);

-- ─── Privileges + RLS ─────────────────────────────────────────────────────────

REVOKE ALL ON public.venue_reviews, public.venue_photos FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.venue_reviews_id_seq, public.venue_photos_id_seq FROM anon, authenticated;

GRANT SELECT (id, venue_id, player_id, author_name, rating, body, created_at, updated_at)
  ON public.venue_reviews TO anon, authenticated;
GRANT SELECT (id, venue_id, storage_path, width, height, caption, credit_name, is_cover, created_at)
  ON public.venue_photos TO anon, authenticated;

ALTER TABLE public.venue_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venue_photos  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read visible reviews" ON public.venue_reviews;
CREATE POLICY "Public read visible reviews" ON public.venue_reviews
  FOR SELECT TO anon, authenticated USING (NOT hidden);

DROP POLICY IF EXISTS "Public read approved photos" ON public.venue_photos;
CREATE POLICY "Public read approved photos" ON public.venue_photos
  FOR SELECT TO anon, authenticated USING (status = 'approved');

-- ─── Review summary per venue ─────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_venue_review_summary()
RETURNS TABLE (venue_id text, reviews int, average numeric)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT r.venue_id, count(*)::int, round(avg(r.rating)::numeric, 2)
  FROM venue_reviews r
  WHERE NOT r.hidden
  GROUP BY r.venue_id
$$;

GRANT EXECUTE ON FUNCTION public.get_venue_review_summary() TO anon, authenticated;

COMMIT;
