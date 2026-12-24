import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";

/** GET /api/admin/players: every player with the fields admins edit, plus contact details (email, phone). */
export async function GET(request: Request) {
  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;

  const { data, error } = await authResult.supabase
    .from("players")
    .select("player_id,name,nickname,email,image_link,initial_rating,created_at,phone_country_code,phone_number,country,preferred_side")
    .order("name", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ players: data ?? [] });
}
