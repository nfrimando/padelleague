import { NextResponse } from "next/server";
import { COMMUNITY_LIMITS } from "@/lib/courts/wiki";
import { notifyVenueEdit, type VenueEditEmail } from "@/lib/email/notifications/venueEdit";
import type { CourtsCaller } from "./user";

/**
 * Checks for a live community write: honeypot, fill time and rate limits (per user and global).
 * Returns a response to send back, or null to go ahead.
 */
export async function guardCommunityWrite(
  caller: CourtsCaller,
  body: Record<string, unknown>,
  opts: { creating?: boolean } = {},
): Promise<NextResponse | null> {
  // Honeypot: pretend success so bots learn nothing.
  if (typeof body.website === "string" && body.website.trim() !== "") return NextResponse.json({ ok: true, ignored: true });
  const elapsed = Number(body.elapsed_ms);
  if (!Number.isFinite(elapsed) || elapsed < COMMUNITY_LIMITS.minFillSeconds * 1000) {
    return NextResponse.json({ error: "That was quick! Please check it and send it again." }, { status: 400 });
  }

  const { db, user } = caller;
  const hourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [mine, all, created] = await Promise.all([
    db.from("venue_revisions").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", hourAgo),
    db.from("venue_revisions").select("id", { count: "exact", head: true }).eq("is_admin", false).gte("created_at", hourAgo),
    opts.creating
      ? db.from("venue_revisions").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("kind", "create").gte("created_at", dayAgo)
      : Promise.resolve({ count: 0, error: null }),
  ]);
  const err = mine.error ?? all.error ?? created.error;
  if (err) {
    console.error("[courts] rate-limit check failed:", err);
    return NextResponse.json({ error: "Editing is unavailable right now." }, { status: 503 });
  }
  if ((mine.count ?? 0) >= COMMUNITY_LIMITS.editsPerUserPerHour || (all.count ?? 0) >= COMMUNITY_LIMITS.globalEditsPerHour) {
    return NextResponse.json({ error: "That's a lot of edits in an hour. Please try again a bit later." }, { status: 429 });
  }
  if ((created.count ?? 0) >= COMMUNITY_LIMITS.newClubsPerUserPerDay) {
    return NextResponse.json({ error: `You can add up to ${COMMUNITY_LIMITS.newClubsPerUserPerDay} clubs a day. Please try again tomorrow.` }, { status: 429 });
  }
  return null;
}

/** The venue (or its club) when it's verified: community edits are refused. */
export async function lockedVenue(
  db: CourtsCaller["db"],
  venueId: string,
): Promise<{ found: false } | { found: true; name: string; locked: boolean; parentId: string | null }> {
  const { data } = await db.from("venues").select("name,verified_at,parent_venue_id").eq("venue_id", venueId).maybeSingle();
  if (!data) return { found: false };
  let locked = !!data.verified_at;
  if (!locked && data.parent_venue_id) {
    const { data: club } = await db.from("venues").select("verified_at").eq("venue_id", data.parent_venue_id).maybeSingle();
    locked = !!club?.verified_at;
  }
  return { found: true, name: String(data.name), locked, parentId: (data.parent_venue_id as string | null) ?? null };
}

export const lockedResponse = () =>
  NextResponse.json({ error: "This club is verified, so it's locked. Email us to change something.", locked: true }, { status: 403 });

/** Admin email for a live edit; never blocks the response. */
export async function notifyEdit(caller: CourtsCaller, e: Omit<VenueEditEmail, "editor">): Promise<void> {
  await notifyVenueEdit({ ...e, editor: caller.user.email ?? caller.user.id }).catch((err) => console.error("[email] notifyVenueEdit", err));
}
