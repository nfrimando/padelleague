import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { ASSESSMENT_COLUMNS, loadSubjects, type AssessmentRow } from "@/app/api/assessments/_lib/assessments";

/** GET /api/admin/assessments — every pending assessment (applicants + recalibrations). */
export async function GET(request: Request) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const { supabase } = auth;

  const { data, error } = await supabase
    .from("assessments")
    .select(ASSESSMENT_COLUMNS)
    .eq("status", "pending")
    .order("requested_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = (data ?? []) as AssessmentRow[];
  if (rows.length === 0) return NextResponse.json({ assessments: [] });

  const [subjects, { data: raterRows }] = await Promise.all([
    loadSubjects(supabase, rows),
    supabase
      .from("assessment_raters")
      .select("assessment_id, rating")
      .in(
        "assessment_id",
        rows.map((r) => r.id),
      ),
  ]);

  const stats = new Map<number, { raters: number; rated: number }>();
  for (const r of raterRows ?? []) {
    const s = stats.get(Number(r.assessment_id)) ?? { raters: 0, rated: 0 };
    s.raters += 1;
    if (r.rating != null) s.rated += 1;
    stats.set(Number(r.assessment_id), s);
  }

  return NextResponse.json({
    assessments: rows.map((r) => {
      const subject = subjects.get(r.id);
      return {
        id: r.id,
        kind: r.kind,
        player_id: r.player_id,
        requested_at: r.requested_at,
        rating_at_request: r.rating_at_request,
        computed_average: r.computed_average,
        requestor_notes: r.requestor_notes,
        subject: {
          name: subject?.name ?? null,
          nickname: subject?.nickname ?? null,
          image_link: subject?.image_link ?? null,
          email: subject?.email ?? null,
          contact: subject?.contact ?? null,
        },
        rater_count: stats.get(r.id)?.raters ?? 0,
        rated_count: stats.get(r.id)?.rated ?? 0,
      };
    }),
  });
}
