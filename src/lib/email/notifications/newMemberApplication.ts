import { sendEmail } from "../send";
import { emailLayout, detailsTable, adminFooter, esc } from "../layout";
import { SITE_URL } from "@/lib/siteConfig";

type Applicant = {
  name: string | null;
  nickname: string | null;
  email: string | null;
  contact: string | null;
  /** Set when someone applied on the applicant's behalf. */
  submittedBy?: string | null;
};

export async function notifyNewMemberApplication(applicant: Applicant): Promise<void> {
  const recipients = [
    process.env.ADMIN_NOTIFICATION_EMAIL,
    ...(process.env.RECRUIT_NOTIFICATION_EMAILS?.split(",") ?? []),
  ]
    .map((e) => e?.trim())
    .filter((e): e is string => Boolean(e));

  const to = [...new Set(recipients)];
  if (to.length === 0) {
    console.warn(
      "[email] No recruit notification recipients configured — skipping notification",
    );
    return;
  }

  const displayName = applicant.name ?? applicant.email ?? "Unknown";
  const subject = `New Member Application: ${displayName}`;
  const adminUrl = `${SITE_URL}/admin?tab=requests`;

  const html = emailLayout({
    heading: "New Member Application",
    intro: "Someone just applied to join Padel League PH.",
    body: detailsTable([
      ["Name", esc(applicant.name ?? "—")],
      ["Nickname", esc(applicant.nickname ?? "—")],
      ["Email", esc(applicant.email ?? "—")],
      ["Contact", esc(applicant.contact ?? "—")],
      applicant.submittedBy ? ["Sent by", `${esc(applicant.submittedBy)} (on their behalf)`] : null,
    ]),
    cta: { label: "Review in Admin Panel", href: adminUrl },
    footer: adminFooter(),
  });

  const result = await sendEmail({ to, subject, html });
  if (!result.ok) {
    console.error("[email] notifyNewMemberApplication failed:", result.error);
  }
}
