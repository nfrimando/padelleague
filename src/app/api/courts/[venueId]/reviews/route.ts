import { NextResponse } from "next/server";
import { REVIEW_LIMITS, validateReview } from "@/lib/courts/community";
import { revalidateCourts } from "@/lib/courts/revalidate";
import { getCourtsCaller, readBody, venueExists } from "../../_lib/user";

type Ctx = { params: Promise<{ venueId: string }> };

const OWN_COLS = "id,venue_id,player_id,author_name,rating,body,hidden,created_at,updated_at";

// The caller's own review of this venue (null if none), plus whether they're a member.
export async function GET(request: Request, { params }: Ctx) {
  const auth = await getCourtsCaller(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const { user, player, db } = auth.caller;
  const { data, error } = await db.from("venue_reviews").select(OWN_COLS).eq("venue_id", venueId).eq("user_id", user.id).maybeSingle();
  if (error) {
    console.error("[courts] read own review:", error);
    return NextResponse.json({ error: "Couldn't load your review." }, { status: 500 });
  }
  return NextResponse.json({ review: data ?? null, member: !!player, nickname: player?.nickname ?? null });
}

// Create or update the caller's review. Body: { rating 1–5, body?, author_name? (non-members) }.
// Reviews go live at once; admins can hide them. Editing keeps an admin's hide in place.
export async function POST(request: Request, { params }: Ctx) {
  const auth = await getCourtsCaller(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const { user, player, db } = auth.caller;
  const body = await readBody(request);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const v = validateReview(body);
  if (!v.ok) return NextResponse.json({ error: "Please check the form.", errors: v.errors }, { status: 400 });
  if (!(await venueExists(db, venueId))) return NextResponse.json({ error: "That venue wasn't found." }, { status: 404 });

  // Members appear under their nickname (the identity rule lets members see real names);
  // everyone else picks a display name.
  const authorName = player ? player.nickname || "Member" : v.value.author_name;
  if (!authorName) {
    return NextResponse.json({ error: "Add a display name.", errors: { author_name: "Required." } }, { status: 400 });
  }

  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count, error: countError } = await db
    .from("venue_reviews")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("updated_at", since);
  if (countError) return NextResponse.json({ error: "Reviews are unavailable right now." }, { status: 503 });
  if ((count ?? 0) >= REVIEW_LIMITS.writesPerHour) {
    return NextResponse.json({ error: "That's a lot of reviews in an hour. Please try again later." }, { status: 429 });
  }

  const { data, error } = await db
    .from("venue_reviews")
    .upsert(
      {
        venue_id: venueId,
        user_id: user.id,
        player_id: player?.player_id ?? null,
        author_name: authorName,
        rating: v.value.rating,
        body: v.value.body,
      },
      { onConflict: "venue_id,user_id" },
    )
    .select(OWN_COLS)
    .single();
  if (error) {
    console.error("[courts] save review:", error);
    return NextResponse.json({ error: "Couldn't save your review." }, { status: 500 });
  }
  revalidateCourts(venueId);
  return NextResponse.json({ ok: true, review: data });
}

export async function DELETE(request: Request, { params }: Ctx) {
  const auth = await getCourtsCaller(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const { user, db } = auth.caller;
  const { error } = await db.from("venue_reviews").delete().eq("venue_id", venueId).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "Couldn't delete your review." }, { status: 500 });
  revalidateCourts(venueId);
  return NextResponse.json({ ok: true });
}
