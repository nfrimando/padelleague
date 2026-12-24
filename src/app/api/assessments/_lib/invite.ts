import type { SupabaseClient } from "@supabase/supabase-js";
import { notifyRecruitInvitation } from "@/lib/email/notifications/recruitInvitation";
import { notifyRecalibrationCalibratorAdded } from "@/lib/email/notifications/recalibrationCalibratorAdded";
import type { AssessmentRow, AssessmentSubject } from "./assessments";

/**
 * Email raters that they've been asked to rate someone. Sequential (Resend rate limit is
 * enforced in sendEmail); each send is awaited and its failure logged, never thrown.
 */
export async function inviteRaters(
  client: SupabaseClient,
  assessment: Pick<AssessmentRow, "id" | "kind" | "rating_at_request">,
  subject: AssessmentSubject,
  raterPlayerIds: number[],
): Promise<void> {
  if (raterPlayerIds.length === 0) return;
  const { data: raters } = await client
    .from("players")
    .select("player_id, name, email")
    .in("player_id", raterPlayerIds);

  for (const rater of raters ?? []) {
    const raterId = Number(rater.player_id);
    if (assessment.kind === "applicant") {
      if (!rater.email) continue;
      await notifyRecruitInvitation({
        referrerPlayerId: raterId,
        referrerEmail: rater.email as string,
        referrerName: (rater.name as string | null) ?? null,
        applicantName: subject.name ?? subject.nickname ?? "a new applicant",
        assessmentId: assessment.id,
      }).catch((err) => console.error(`[email] notifyRecruitInvitation failed for player_id=${raterId}:`, err));
    } else {
      await notifyRecalibrationCalibratorAdded({
        calibratorPlayerId: raterId,
        assessmentId: assessment.id,
        requestorName: subject.name,
        requestorNickname: subject.nickname,
        ratingAtRequest: Number(assessment.rating_at_request ?? 0),
      }).catch((err) =>
        console.error(`[email] notifyRecalibrationCalibratorAdded failed for player_id=${raterId}:`, err),
      );
    }
  }
}
