import { NextResponse } from "next/server";
import { getAuthorizedAdminClient, type AdminSupabaseClient } from "@/app/api/admin/_lib/auth";
import { ADMIN_COURT_COLS, ADMIN_VENUE_COLS, dbError } from "./_lib";

const PHOTO_COLS = "id,venue_id,storage_path,width,height,caption,credit_name,status,is_cover,created_at";

/** Photos for review and editing; without the focus columns until migration 20261225000004 is applied. */
async function selectPhotos(db: AdminSupabaseClient) {
  const run = (cols: string) =>
    db.from("venue_photos").select(cols).neq("status", "uploading").order("created_at", { ascending: false }).limit(1000);
  const withFocus = await run(`${PHOTO_COLS},focus_x,focus_y`);
  return withFocus.error ? run(PHOTO_COLS) : withFocus;
}

// Everything Admin › Courts needs in one request: venues and courts with internal columns,
// history, the review queues and match labels not linked to a venue.
export async function GET(request: Request) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const db = auth.supabase;

  const [venues, courts, history, subs, photos, reviews, unlinked] = await Promise.all([
    db.from("venues").select(ADMIN_VENUE_COLS).order("name").range(0, 4999),
    db.from("courts").select(ADMIN_COURT_COLS).order("court_id").range(0, 9999),
    db.from("venue_status_history").select("id,venue_id,event,event_date,date_precision,detail,source").range(0, 9999),
    db.from("venue_submissions")
      .select("id,submitted_at,venue_id,new_venue_name,change_type,details,source_url,contact_private,review_status,proposed,user_id,reviewed_at")
      .order("submitted_at", { ascending: false })
      .limit(200),
    selectPhotos(db),
    db.from("venue_reviews")
      .select("id,venue_id,player_id,author_name,rating,body,hidden,created_at,updated_at")
      .order("updated_at", { ascending: false })
      .limit(200),
    db.from("matches").select("venue").is("venue_id", null).not("venue", "is", null).range(0, 9999),
  ]);
  const err = venues.error ?? courts.error ?? history.error ?? subs.error ?? photos.error ?? reviews.error ?? unlinked.error;
  if (err) return dbError("load", err);

  const labelCounts = new Map<string, number>();
  for (const m of (unlinked.data ?? []) as { venue: string }[]) {
    labelCounts.set(m.venue, (labelCounts.get(m.venue) ?? 0) + 1);
  }

  return NextResponse.json({
    venues: venues.data ?? [],
    courts: courts.data ?? [],
    history: history.data ?? [],
    submissions: subs.data ?? [],
    photos: photos.data ?? [],
    reviews: reviews.data ?? [],
    unlinkedLabels: [...labelCounts.entries()]
      .map(([label, matches]) => ({ label, matches }))
      .sort((a, b) => b.matches - a.matches),
  });
}
