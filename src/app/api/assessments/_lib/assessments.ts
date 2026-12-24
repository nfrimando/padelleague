import type { SupabaseClient } from "@supabase/supabase-js";
import type { AssessmentKind, AssessmentOutcome, AssessmentStatus } from "@/lib/assessment/resolve";
import type { SurveyState } from "@/lib/assessment/survey";

export const ASSESSMENT_COLUMNS =
  "id, kind, application_id, player_id, status, outcome, rating_at_request, requestor_notes, computed_average, resolved_rating, admin_notes, requested_at, resolved_at";

export type AssessmentRow = {
  id: number;
  kind: AssessmentKind;
  application_id: string | null;
  player_id: number | null;
  status: AssessmentStatus;
  outcome: AssessmentOutcome | null;
  rating_at_request: number | null;
  requestor_notes: string | null;
  computed_average: number | null;
  resolved_rating: number | null;
  admin_notes: string | null;
  requested_at: string;
  resolved_at: string | null;
};

export const RATER_COLUMNS =
  "id, assessment_id, rater_player_id, rating, notes, survey_answers, invited, submitted_at, created_at";

export type RaterRow = {
  id: number;
  assessment_id: number;
  rater_player_id: number;
  rating: number | null;
  notes: string | null;
  survey_answers: SurveyState | null;
  invited: boolean;
  submitted_at: string | null;
  created_at: string;
};

/** Who is being assessed: the applicant (from the application) or the existing player. */
export type AssessmentSubject = {
  name: string | null;
  nickname: string | null;
  image_link: string | null;
  email: string | null;
  contact: string | null;
  /** Applicants only: who sent the application on their behalf. */
  submitted_by?: string | null;
};

export function parseAssessmentId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function loadAssessment(client: SupabaseClient, id: number): Promise<AssessmentRow | null> {
  const { data } = await client.from("assessments").select(ASSESSMENT_COLUMNS).eq("id", id).maybeSingle();
  return (data as AssessmentRow | null) ?? null;
}

export async function loadSubjects(
  client: SupabaseClient,
  rows: Pick<AssessmentRow, "id" | "kind" | "application_id" | "player_id">[],
): Promise<Map<number, AssessmentSubject>> {
  const out = new Map<number, AssessmentSubject>();
  const appIds = rows.filter((r) => r.kind === "applicant" && r.application_id).map((r) => r.application_id!);
  const playerIds = rows.filter((r) => r.kind === "recalibration" && r.player_id).map((r) => r.player_id!);

  const [apps, players] = await Promise.all([
    appIds.length
      ? client
          .from("signups_players")
          .select("id, applicant_name, applicant_nickname, applicant_image_url, applicant_email, applicant_contact, submitted_by_name")
          .in("id", appIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    playerIds.length
      ? client.from("players").select("player_id, name, nickname, image_link, email").in("player_id", playerIds)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);

  const appById = new Map((apps.data ?? []).map((a) => [a.id as string, a]));
  const playerById = new Map((players.data ?? []).map((p) => [Number(p.player_id), p]));

  for (const r of rows) {
    if (r.kind === "applicant") {
      const a = appById.get(r.application_id ?? "");
      out.set(r.id, {
        name: (a?.applicant_name as string | null) ?? null,
        nickname: (a?.applicant_nickname as string | null) ?? null,
        image_link: (a?.applicant_image_url as string | null) ?? null,
        email: (a?.applicant_email as string | null) ?? null,
        contact: (a?.applicant_contact as string | null) ?? null,
        submitted_by: (a?.submitted_by_name as string | null) ?? null,
      });
    } else {
      const p = playerById.get(Number(r.player_id));
      out.set(r.id, {
        name: (p?.name as string | null) ?? null,
        nickname: (p?.nickname as string | null) ?? null,
        image_link: (p?.image_link as string | null) ?? null,
        email: (p?.email as string | null) ?? null,
        contact: null,
      });
    }
  }
  return out;
}

export function subjectLabel(subject: AssessmentSubject | undefined): string {
  return subject?.nickname ?? subject?.name ?? "the player";
}

/** Recompute and store the average of submitted ratings (kept fresh for lists). */
export async function refreshAverage(client: SupabaseClient, assessmentId: number): Promise<number | null> {
  const { data } = await client.from("assessment_raters").select("rating").eq("assessment_id", assessmentId);
  const list = (data ?? [])
    .map((r) => (r.rating == null ? null : Number(r.rating)))
    .filter((r): r is number => r != null && Number.isFinite(r));
  const avg = list.length ? Math.round((list.reduce((s, r) => s + r, 0) / list.length) * 100) / 100 : null;
  await client
    .from("assessments")
    .update({ computed_average: avg, updated_at: new Date().toISOString() })
    .eq("id", assessmentId);
  return avg;
}
