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

const REVISION_COLS = "id,venue_id,user_id,is_admin,kind,before,after,created_at,reverted_at";

/** Venues with the verified badge; without it until migration 20261227000001 is applied. */
async function selectVenues(db: AdminSupabaseClient) {
  const run = (cols: string) => db.from("venues").select(cols).order("name").range(0, 4999);
  const withWiki = await run(`${ADMIN_VENUE_COLS},verified_at`);
  return withWiki.error ? run(ADMIN_VENUE_COLS) : withWiki;
}

// Everything Admin › Courts needs in one request: venues and courts with internal columns,
// history, the review queues and match labels not linked to a venue.
export async function GET(request: Request) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const db = auth.supabase;

  const [venues, courts, history, subs, photos, unlinked, revisions] = await Promise.all([
    selectVenues(db),
    db.from("courts").select(ADMIN_COURT_COLS).order("court_id").range(0, 9999),
    db.from("venue_status_history").select("id,venue_id,event,event_date,date_precision,detail,source").range(0, 9999),
    db.from("venue_submissions")
      .select("id,submitted_at,venue_id,new_venue_name,change_type,details,source_url,contact_private,review_status,proposed,user_id,reviewed_at")
      .order("submitted_at", { ascending: false })
      .limit(200),
    selectPhotos(db),
    db.from("matches").select("venue").is("venue_id", null).not("venue", "is", null).range(0, 9999),
    db.from("venue_revisions").select(REVISION_COLS).order("created_at", { ascending: false }).limit(200),
  ]);
  const err = venues.error ?? courts.error ?? history.error ?? subs.error ?? photos.error ?? unlinked.error;
  if (err) return dbError("load", err);

  const labelCounts = new Map<string, number>();
  for (const m of (unlinked.data ?? []) as { venue: string }[]) {
    labelCounts.set(m.venue, (labelCounts.get(m.venue) ?? 0) + 1);
  }

  // Who made each community edit: their sign-in email (admin-only view).
  const revs = revisions.error ? [] : ((revisions.data ?? []) as unknown as { user_id: string | null }[]);
  const userIds = [...new Set(revs.map((r) => r.user_id).filter((u): u is string => !!u))];
  const emails = new Map<string, string>();
  await Promise.all(
    userIds.slice(0, 100).map(async (id) => {
      const { data } = await db.auth.admin.getUserById(id);
      if (data?.user?.email) emails.set(id, data.user.email);
    }),
  );

  return NextResponse.json({
    venues: venues.data ?? [],
    revisions: revs.map((r) => ({ ...r, editor: r.user_id ? (emails.get(r.user_id) ?? null) : null })),
    courts: courts.data ?? [],
    history: history.data ?? [],
    submissions: subs.data ?? [],
    photos: photos.data ?? [],
    unlinkedLabels: [...labelCounts.entries()]
      .map(([label, matches]) => ({ label, matches }))
      .sort((a, b) => b.matches - a.matches),
  });
}
