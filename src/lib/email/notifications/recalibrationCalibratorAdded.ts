import { sendEmail } from "../send";
import { emailLayout, para, panel, memberFooter, esc } from "../layout";
import { buildUnsubscribeUrl } from "../unsubscribeToken";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { SITE_URL } from "@/lib/siteConfig";

type RecalibrationCalibratorAdded = {
  calibratorPlayerId: number;
  assessmentId: number;
  requestorName: string | null;
  requestorNickname: string | null;
  ratingAtRequest: number;
};

function buildEmailHtml({
  calibratorName,
  requestorDisplayName,
  ratingAtRequest,
  reviewUrl,
  unsubscribeAllUrl,
}: {
  calibratorName: string;
  requestorDisplayName: string;
  ratingAtRequest: number;
  reviewUrl: string;
  unsubscribeAllUrl: string;
}): string {
  return emailLayout({
    heading: "You've Been Added as a Calibrator",
    intro: `Hi ${esc(calibratorName)}, you've been asked to help recalibrate a member's rating on Padel League PH.`,
    body:
      panel({
        label: "Player",
        value: esc(requestorDisplayName),
        note: `Current rating: ${ratingAtRequest.toFixed(2)}`,
      }) +
      para(
        `Click below to view their profile and submit your independent rating assessment. Only your
        rating is required &mdash; notes are optional.`,
      ),
    cta: { label: "Submit Your Assessment", href: reviewUrl },
    footer: memberFooter({ unsubscribeUrl: unsubscribeAllUrl }),
  });
}

export async function notifyRecalibrationCalibratorAdded(
  data: RecalibrationCalibratorAdded,
): Promise<void> {
  const { calibratorPlayerId, assessmentId, requestorName, requestorNickname, ratingAtRequest } = data;

  const supabase = getServerServiceClient();
  const { data: player } = await supabase
    .from("players")
    .select("name, nickname, email, is_notifications_subscribed")
    .eq("player_id", calibratorPlayerId)
    .maybeSingle();

  if (!player?.email) return;
  if (player.is_notifications_subscribed === false) return;

  const { data: prefRow } = await supabase
    .from("player_notification_preferences")
    .select("subscribed")
    .eq("player_id", calibratorPlayerId)
    .eq("notif_type", "recruit_invitation")
    .maybeSingle();
  if (prefRow?.subscribed === false) return;

  const calibratorName = (player.nickname as string | null) ?? (player.name as string | null) ?? "Member";
  const requestorDisplayName = requestorNickname ?? requestorName ?? "Unknown player";
  const reviewUrl = `${SITE_URL}/assess/${assessmentId}`;
  const unsubscribeAllUrl = buildUnsubscribeUrl(calibratorPlayerId, "all");

  const subject = `Help Recalibrate ${requestorDisplayName}'s Rating (#${assessmentId})`;
  const html = buildEmailHtml({
    calibratorName,
    requestorDisplayName,
    ratingAtRequest,
    reviewUrl,
    unsubscribeAllUrl,
  });

  const result = await sendEmail({ to: player.email as string, subject, html });
  if (!result.ok) {
    console.error(
      `[email] notifyRecalibrationCalibratorAdded failed for player_id=${calibratorPlayerId}:`,
      result.error,
    );
  }
}
