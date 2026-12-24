import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { VENUE_ID_RE, slugify, validateVenueForm } from "@/lib/courts/inputs";
import { logRevision } from "@/lib/courts/write";
import { bad, dbError, readJson, revalidateCourts } from "../_lib";

// Create a venue. Body: { venue_id?, form: VenueForm, courts?: number }.
// venue_id defaults to a slug of the name; it is permanent once created.
export async function POST(request: Request) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const body = await readJson(request);
  if (!body) return bad("Invalid request.");

  const form = (body.form ?? {}) as Record<string, unknown>;
  const v = validateVenueForm({ status: "Open", ...form }, { requireName: true });
  if (!v.ok) return bad("Please check the highlighted fields.", { errors: v.errors });

  const venueId = typeof body.venue_id === "string" && body.venue_id.trim() ? body.venue_id.trim() : slugify(v.value.name ?? "");
  if (!VENUE_ID_RE.test(venueId)) return bad("The id must be lowercase letters, digits and single hyphens.", { errors: { venue_id: "Invalid id." } });

  const db = auth.supabase;
  const { data: existing } = await db.from("venues").select("venue_id").eq("venue_id", venueId).maybeSingle();
  if (existing) return bad(`The id "${venueId}" is taken.`, { errors: { venue_id: "Already used." } }, 409);

  const { error } = await db.from("venues").insert({ venue_id: venueId, ...v.value, created_by: auth.userId });
  if (error) return dbError("create venue", error);

  const n = Math.max(0, Math.min(40, Math.floor(Number(body.courts) || 0)));
  if (n > 0) {
    const rows = Array.from({ length: n }, (_, i) => ({
      court_id: `${venueId}-${i + 1}`,
      venue_id: venueId,
      court_label: `Court ${i + 1}`,
      status: v.value.status ?? "Open",
    }));
    const { error: courtsError } = await db.from("courts").insert(rows);
    if (courtsError) return dbError("create courts", courtsError);
  }
  await logRevision(db, { venueId, userId: auth.userId, isAdmin: true, kind: "create", before: null, after: { ...v.value, courts: n } });

  revalidateCourts(venueId);
  return NextResponse.json({ ok: true, venue_id: venueId });
}
