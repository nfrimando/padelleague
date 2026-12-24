import { sendEmail } from "../send";
import { emailLayout, detailsTable, adminFooter, esc } from "../layout";
import { SITE_URL } from "@/lib/siteConfig";

type RecalibrationRequested = {
  assessmentId: number;
  playerName: string | null;
  playerNickname: string | null;
  currentRating: number;
};

export async function notifyRecalibrationRequested(data: RecalibrationRequested): Promise<void> {
  const to = process.env.ADMIN_NOTIFICATION_EMAIL;
  if (!to) {
    console.warn("[email] ADMIN_NOTIFICATION_EMAIL is not set — skipping notification");
    return;
  }

  const displayName = data.playerNickname ?? data.playerName ?? "Unknown player";
  const subject = `Recalibration Request: ${displayName} (#${data.assessmentId})`;
  const reviewUrl = `${SITE_URL}/admin?tab=requests&assessment=${data.assessmentId}`;

  const html = emailLayout({
    heading: "New Recalibration Request",
    intro: "A player has requested a rating recalibration on Padel League PH.",
    body: detailsTable([
      ["Player", esc(data.playerName ?? "—")],
      ["Nickname", esc(data.playerNickname ?? "—")],
      ["Current Rating", data.currentRating.toFixed(2)],
      ["Request ID", `#${data.assessmentId}`],
    ]),
    cta: { label: "Review Request", href: reviewUrl },
    footer: adminFooter(),
  });

  const result = await sendEmail({ to, subject, html });
  if (!result.ok) {
    console.error("[email] notifyRecalibrationRequested failed:", result.error);
  }
}
