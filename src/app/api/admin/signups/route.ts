import { NextResponse } from "next/server";
import {
  getAuthorizedAdminClient,
  normalizeRequiredPositiveInteger,
} from "@/app/api/admin/_lib/auth";
/** GET /api/admin/signups?event_id=123 — an event's signups, with their players and payments. */
export async function GET(request: Request) {
  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;

  const url = new URL(request.url);
  const rawEventId = url.searchParams.get("event_id");
  const eventId = normalizeRequiredPositiveInteger(rawEventId);

  if (eventId === null) {
    return NextResponse.json({ error: "event_id is required." }, { status: 400 });
  }

  const { supabase } = authResult;

  const { data, error } = await supabase
    .from("signups_events")
    .select(
      "id,player_id,event_id,status,pair_id,looking_for_partner,applicant_name,applicant_contact,applicant_email,created_at,updated_at,player:player_id(player_id,name,email,nickname,image_link,phone_country_code,phone_number),payments(id,status,method,amount,paid_at)",
    )
    .eq("event_id", eventId)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ signups: data ?? [] });
}
