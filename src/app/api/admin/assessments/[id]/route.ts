import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import {
  RATER_COLUMNS,
  loadAssessment,
  loadSubjects,
  parseAssessmentId,
  type RaterRow,
} from "@/app/api/assessments/_lib/assessments";
import { fetchLatestRatingsByPlayerIds } from "@/lib/ratingLedger";

/** GET /api/admin/assessments/[id] — one assessment with its raters and their survey trails. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const id = parseAssessmentId((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid assessment id." }, { status: 400 });

  const assessment = await loadAssessment(supabase, id);
  if (!assessment) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const [subjects, { data: raterData }] = await Promise.all([
    loadSubjects(supabase, [assessment]),
    supabase
      .from("assessment_raters")
      .select(`${RATER_COLUMNS}, player:players!rater_player_id(player_id, name, nickname, image_link)`)
      .eq("assessment_id", id)
      .order("created_at", { ascending: true }),
  ]);
  const subject = subjects.get(id) ?? null;

  let currentRating: number | null = null;
  if (assessment.kind === "recalibration" && assessment.player_id) {
    currentRating =
      (await fetchLatestRatingsByPlayerIds(supabase, [assessment.player_id])).get(String(assessment.player_id)) ??
      null;
  }

  // An applicant whose email already belongs to a player gets linked to that player on approve.
  let existingPlayer: { player_id: number; name: string | null; nickname: string | null } | null = null;
  if (assessment.kind === "applicant" && assessment.status === "pending" && subject?.email) {
    const { data } = await supabase
      .from("players")
      .select("player_id, name, nickname")
      .eq("email", subject.email)
      .maybeSingle();
    if (data) {
      existingPlayer = {
        player_id: Number(data.player_id),
        name: (data.name as string | null) ?? null,
        nickname: (data.nickname as string | null) ?? null,
      };
    }
  }

  const raters = ((raterData ?? []) as unknown as Array<RaterRow & { player: unknown }>).map((r) => ({
    ...r,
    rating: r.rating == null ? null : Number(r.rating),
  }));

  return NextResponse.json({
    assessment,
    subject,
    currentRating,
    existingPlayer,
    raters,
  });
}
