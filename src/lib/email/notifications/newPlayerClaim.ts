import { sendEmail } from "../send";
import { emailLayout, detailsTable, adminFooter, esc } from "../layout";
import { SITE_URL } from "@/lib/siteConfig";

type Claim = {
  claimantName: string | null;
  claimantEmail: string;
  playerName: string | null;
  playerNickname: string | null;
};

export async function notifyNewPlayerClaim(claim: Claim): Promise<void> {
  const to = process.env.ADMIN_NOTIFICATION_EMAIL;
  if (!to) {
    console.warn("[email] ADMIN_NOTIFICATION_EMAIL is not set — skipping notification");
    return;
  }

  const displayName = claim.claimantName ?? claim.claimantEmail ?? "Unknown";
  const subject = `New Player Claim: ${displayName}`;
  const adminUrl = `${SITE_URL}/admin?tab=requests`;

  const html = emailLayout({
    heading: "New Player Claim",
    intro: "Someone just submitted a profile claim on Padel League PH.",
    body: detailsTable([
      ["Claimant Name", esc(claim.claimantName ?? "—")],
      ["Claimant Email", esc(claim.claimantEmail)],
      ["Player Name", esc(claim.playerName ?? "—")],
      ["Nickname", esc(claim.playerNickname ?? "—")],
    ]),
    cta: { label: "Review in Admin Panel", href: adminUrl },
    footer: adminFooter(),
  });

  const result = await sendEmail({ to, subject, html });
  if (!result.ok) {
    console.error("[email] notifyNewPlayerClaim failed:", result.error);
  }
}
