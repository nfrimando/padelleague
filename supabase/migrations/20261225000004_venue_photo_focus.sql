-- Courts: a focal point per venue photo, so the cover can be recentred for every crop
-- (tiles, the map card, the venue hero, the gallery).
--
-- focus_x / focus_y are CSS object-position percentages (0 = left/top, 100 = right/bottom).
-- 50/50 is the centre, which is what every photo showed before this column existed.
-- Expand only: new columns with defaults, so older code keeps working.

BEGIN;

ALTER TABLE public.venue_photos
  ADD COLUMN IF NOT EXISTS focus_x smallint NOT NULL DEFAULT 50 CHECK (focus_x BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS focus_y smallint NOT NULL DEFAULT 50 CHECK (focus_y BETWEEN 0 AND 100);

GRANT SELECT (focus_x, focus_y) ON public.venue_photos TO anon, authenticated;

COMMIT;
