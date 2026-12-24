import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { HISTORY_EVENTS, cleanText, parsePartialDate } from "@/lib/courts/inputs";
import { bad, dbError, readJson, revalidateCourts } from "../../../_lib";

type Ctx = { params: Promise<{ venueId: string }> };

// Add a history event. Body: { event, date (partial text), source?, detail? }.
export async function POST(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const body = await readJson(request);
  if (!body) return bad("Invalid request.");

  const event = cleanText(body.event);
  if (!event || !(HISTORY_EVENTS as readonly string[]).includes(event)) return bad("Choose an event.", { errors: { event: "Required." } });
  const date = parsePartialDate(typeof body.date === "string" ? body.date : "");
  if (date === "invalid") return bad("Bad date.", { errors: { date: "Use 2025, 2025-07, 2025-07-14 or by 2025-07-14." } });

  const { error } = await auth.supabase.from("venue_status_history").insert({
    venue_id: venueId,
    event,
    event_date: date?.date ?? null,
    date_precision: date?.precision ?? null,
    source: cleanText(body.source, 1000),
    detail: cleanText(body.detail, 2000),
  });
  if (error) return dbError("add history", error);
  revalidateCourts(venueId);
  return NextResponse.json({ ok: true });
}

// Remove a history event: ?id=<id>.
export async function DELETE(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { venueId } = await params;
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return bad("Missing id.");
  const { error } = await auth.supabase.from("venue_status_history").delete().eq("id", id).eq("venue_id", venueId);
  if (error) return dbError("delete history", error);
  revalidateCourts(venueId);
  return NextResponse.json({ ok: true });
}
