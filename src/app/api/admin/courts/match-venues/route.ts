import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { cleanText } from "@/lib/courts/inputs";
import { bad, dbError, readJson, revalidateCourts } from "../_lib";

// Link a free-text match label to a venue. Body: { label, venue_id }.
// Adds the label as an alias (so future matches resolve through the trigger) and backfills.
export async function POST(request: Request) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  const label = typeof body?.label === "string" ? body.label : null;
  const venueId = cleanText(body?.venue_id);
  if (!label || !label.trim() || !venueId) return bad("Choose a label and a venue.");

  const db = auth.supabase;
  const { data: venue, error } = await db.from("venues").select("venue_id,name,aliases").eq("venue_id", venueId).maybeSingle();
  if (error) return dbError("read venue", error);
  if (!venue) return bad("Venue not found.", undefined, 404);

  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const aliases = (venue.aliases ?? []) as string[];
  if (norm(venue.name) !== norm(label) && !aliases.some((a) => norm(a) === norm(label))) {
    const { error: aliasError } = await db.from("venues").update({ aliases: [...aliases, label.trim()] }).eq("venue_id", venueId);
    if (aliasError) return dbError("add alias", aliasError);
  }

  const { data: linked, error: linkError } = await db
    .from("matches")
    .update({ venue_id: venueId })
    .eq("venue", label)
    .is("venue_id", null)
    .select("match_id");
  if (linkError) return dbError("link matches", linkError);

  revalidateCourts(venueId);
  return NextResponse.json({ ok: true, linked: linked?.length ?? 0 });
}
