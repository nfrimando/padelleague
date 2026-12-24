import { NextResponse } from "next/server";

export { revalidateCourts } from "@/lib/courts/revalidate";

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const bad = (error: string, extra?: Record<string, unknown>, status = 400) =>
  NextResponse.json({ error, ...extra }, { status });

export const dbError = (scope: string, err: { message?: string } | null) => {
  console.error(`[admin/courts] ${scope}:`, err);
  return NextResponse.json({ error: err?.message || "Database error." }, { status: 500 });
};

export const ADMIN_VENUE_COLS =
  "venue_id,name,status,city,province,region,confidence,opened_on,opened_precision,closed_on,closed_precision," +
  "venue_type,access,operator,aliases,booking_url,latitude,longitude,google_place_id,last_checked,source_1,source_2,notes,updated_at,parent_venue_id,site_label";
export const ADMIN_COURT_COLS =
  "court_id,venue_id,court_label,surface_color,color_basis,cover,glass,status,added_on,added_precision,removed_on,removed_precision,notes";
