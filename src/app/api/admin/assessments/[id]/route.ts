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
      .select(`${RATER_COLUMNS}, player:players!rater_player_id(player_id, name, nickname, image_link, email, phone_country_code, phone_number)`)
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

  // An applicant who may already have a profile the organizers made (same name or nickname,
  // not claimed yet): they should claim it instead of becoming a second player.
  let possibleMatches: { player_id: number; name: string | null; nickname: string | null }[] = [];
  if (assessment.kind === "applicant" && assessment.status === "pending" && !existingPlayer) {
    const like = (v: string) => v.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
    const lookups = [
      subject?.name?.trim() ? like(subject.name) : null,
      subject?.nickname?.trim() ? like(subject.nickname) : null,
    ];
    const [byName, byNickname] = await Promise.all(
      lookups.map((v, i) =>
        v
          ? supabase
              .from("players")
              .select("player_id, name, nickname")
              .is("email", null)
              .ilike(i === 0 ? "name" : "nickname", v)
              .limit(5)
          : Promise.resolve({ data: [] as Record<string, unknown>[] }),
      ),
    );
    const seen = new Set<number>();
    for (const row of [...(byName.data ?? []), ...(byNickname.data ?? [])]) {
      const id = Number(row.player_id);
      if (seen.has(id)) continue;
      seen.add(id);
      possibleMatches.push({
        player_id: id,
        name: (row.name as string | null) ?? null,
        nickname: (row.nickname as string | null) ?? null,
      });
    }
    possibleMatches = possibleMatches.slice(0, 5);
  }

  // No email back to the browser: just whether they have an account (else ask them on WhatsApp).
  type RaterPlayer = Record<string, unknown> | null;
  const raters = ((raterData ?? []) as unknown as Array<RaterRow & { player: RaterPlayer }>).map((r) => {
    const { email, ...player } = r.player ?? {};
    return {
      ...r,
      rating: r.rating == null ? null : Number(r.rating),
      player: r.player ? { ...player, has_account: Boolean(email) } : null,
    };
  });

  return NextResponse.json({
    assessment,
    subject,
    currentRating,
    existingPlayer,
    possibleMatches,
    raters,
  });
}
