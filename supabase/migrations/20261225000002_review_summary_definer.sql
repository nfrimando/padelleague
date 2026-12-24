-- get_venue_review_summary filters on venue_reviews.hidden, which anon/authenticated can't
-- select (column grants). Run it as the owner: it only returns per-venue counts and averages.
CREATE OR REPLACE FUNCTION public.get_venue_review_summary()
RETURNS TABLE (venue_id text, reviews int, average numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.venue_id, count(*)::int, round(avg(r.rating)::numeric, 2)
  FROM venue_reviews r
  WHERE NOT r.hidden
  GROUP BY r.venue_id
$$;

REVOKE ALL ON FUNCTION public.get_venue_review_summary() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_venue_review_summary() TO anon, authenticated;
