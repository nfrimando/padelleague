import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { getServerServiceClient, getServerUserClient } from "@/app/api/_lib/supabase";

export type CourtsCaller = {
  user: User;
  /** The linked players row, when the caller is a member. */
  player: { player_id: number; nickname: string | null } | null;
  db: ReturnType<typeof getServerServiceClient>;
};

/** The signed-in caller (Bearer token), or a 401 response. */
export async function getCourtsCaller(request: Request): Promise<{ ok: true; caller: CourtsCaller } | { ok: false; response: NextResponse }> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return { ok: false, response: NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  }
  let db;
  try {
    const { data, error } = await getServerUserClient(authorization).auth.getUser();
    if (error || !data.user) {
      return { ok: false, response: NextResponse.json({ error: "Your session has expired. Please sign in again." }, { status: 401 }) };
    }
    db = getServerServiceClient();
    const email = data.user.email;
    let player: CourtsCaller["player"] = null;
    if (email) {
      // Same link rule as the rest of the app: players.email = auth email.
      const { data: row } = await db.from("players").select("player_id,nickname").eq("email", email).maybeSingle();
      if (row) player = { player_id: Number(row.player_id), nickname: (row.nickname as string | null) ?? null };
    }
    return { ok: true, caller: { user: data.user, player, db } };
  } catch (e) {
    console.error("[courts] caller lookup failed:", e);
    return { ok: false, response: NextResponse.json({ error: "Unavailable right now." }, { status: 503 }) };
  }
}

/** True for a club's id. A site's id is refused: reviews and photos belong to the club. */
export async function venueExists(db: CourtsCaller["db"], venueId: string): Promise<boolean> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(venueId)) return false;
  const { data } = await db.from("venues").select("venue_id,parent_venue_id").eq("venue_id", venueId).maybeSingle();
  return !!data && !data.parent_venue_id;
}

export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await request.text();
    if (text.length > 16 * 1024) return null;
    const body: unknown = JSON.parse(text || "{}");
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
