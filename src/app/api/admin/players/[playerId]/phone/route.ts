import { NextResponse } from "next/server";
import { getAuthorizedAdminClient, isRecord, normalizeRequiredPositiveInteger } from "@/app/api/admin/_lib/auth";
import { splitPhone } from "@/lib/membership/apply";

/**
 * PATCH /api/admin/players/:playerId/phone  { phone: "0917 123 4567" | "+65 8123 4567" | null }
 * Sets (or clears, with null / "") a player's WhatsApp number.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ playerId: string }> }) {
  const playerId = normalizeRequiredPositiveInteger((await params).playerId);
  if (playerId === null) return NextResponse.json({ error: "playerId must be a positive integer." }, { status: 400 });

  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!isRecord(body) || (body.phone !== null && typeof body.phone !== "string")) {
    return NextResponse.json({ error: "phone must be a string or null." }, { status: 400 });
  }

  const raw = typeof body.phone === "string" ? body.phone.trim() : "";
  const phone = raw ? splitPhone(raw) : null;
  if (raw && !phone) {
    return NextResponse.json(
      { error: "That doesn't look like a phone number. Use 0917 123 4567, or +65 8123 4567 for abroad." },
      { status: 400 },
    );
  }

  const { data, error } = await authResult.supabase
    .from("players")
    .update({ phone_country_code: phone?.code ?? null, phone_number: phone?.number ?? null })
    .eq("player_id", playerId)
    .select("player_id, phone_country_code, phone_number")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Player not found." }, { status: 404 });
  return NextResponse.json({ player: data });
}
