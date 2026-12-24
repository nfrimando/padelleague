import { NextResponse } from "next/server";
import { getServerAnonClient } from "@/app/api/_lib/supabase";

/**
 * GET /api/events — public list of all published, non-deleted events.
 * Events are created by admins (`/api/admin/events`); members can't propose them.
 */
export async function GET() {
  const supabase = getServerAnonClient();

  const { data, error } = await supabase
    .from("events")
    .select("*")
    .is("deleted_at", null)
    .eq("visibility", "published")
    .order("start_date", { ascending: false, nullsFirst: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ events: data ?? [] });
}
