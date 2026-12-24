import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { isAdminUser } from "@/app/api/events/_lib/auth";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/**
 * GET /api/events/[id] — a published event, or a draft for admins.
 * Events are created and edited in Admin › Events (`/api/admin/events`).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const eventId = parseInt(id, 10);
  if (isNaN(eventId)) {
    return NextResponse.json({ error: "Invalid event ID." }, { status: 400 });
  }

  const { data: published, error } = await createClient(supabaseUrl, supabaseAnonKey)
    .from("events")
    .select("*")
    .eq("event_id", eventId)
    .eq("visibility", "published")
    .is("deleted_at", null)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (published) {
    return NextResponse.json({ event: published });
  }

  // Drafts are visible to admins only.
  if (!(await isAdminUser(request.headers.get("authorization")))) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  const { data: draft, error: draftError } = await getServerServiceClient()
    .from("events")
    .select("*")
    .eq("event_id", eventId)
    .is("deleted_at", null)
    .maybeSingle();

  if (draftError) {
    return NextResponse.json({ error: draftError.message }, { status: 500 });
  }
  if (!draft) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }
  return NextResponse.json({ event: draft });
}
