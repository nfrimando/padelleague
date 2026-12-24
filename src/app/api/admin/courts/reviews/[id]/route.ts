import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { bad, dbError, readJson, revalidateCourts } from "../../_lib";

type Ctx = { params: Promise<{ id: string }> };

// Hide or unhide a review. Body: { hidden: boolean }.
export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return bad("Bad id.");
  const hidden = (await readJson(request))?.hidden;
  if (typeof hidden !== "boolean") return bad("Send { hidden: true | false }.");

  const { data, error } = await auth.supabase
    .from("venue_reviews")
    .update({ hidden })
    .eq("id", id)
    .select("venue_id")
    .maybeSingle();
  if (error) return dbError("hide review", error);
  if (!data) return bad("Review not found.", undefined, 404);
  revalidateCourts(data.venue_id);
  return NextResponse.json({ ok: true });
}
