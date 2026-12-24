import { sendEmail } from "../send";
import { emailLayout, link, adminFooter, esc } from "../layout";
import { SITE_URL } from "@/lib/siteConfig";

type VenueSubmissionEmail = {
  id: number;
  venueName: string;
  venueId: string | null;
  changeType: string;
  details: string;
  sourceUrl: string | null;
  contact: string | null;
  /** Structured changes from a signed-in suggestion: field label → suggested value. */
  proposed?: Record<string, string> | null;
};

/**
 * Admin alert for a court-map contribution: "Suggest an edit", "Add a missing club" or a new photo.
 * All user text is escaped.
 */
export async function notifyVenueSubmission(s: VenueSubmissionEmail): Promise<void> {
  const to = process.env.ADMIN_NOTIFICATION_EMAIL;
  if (!to) {
    console.warn("[email] ADMIN_NOTIFICATION_EMAIL is not set — skipping notification");
    return;
  }

  // Subject carries the venue name + change type + id so Gmail never threads separate submissions.
  const subjectName = s.venueName.replace(/[\r\n]+/g, " ").slice(0, 80);
  const subject = `Court map ${s.changeType}: ${subjectName} (#${s.id})`;
  const venueLink = s.venueId ? `${SITE_URL}/courts/${encodeURIComponent(s.venueId)}` : null;
  const adminLink = `${SITE_URL}/admin?tab=COURTS`;
  const row = (label: string, value: string) => `
    <tr>
      <td style="padding: 8px 0; color: #555; width: 120px; vertical-align: top;">${label}</td>
      <td style="padding: 8px 0; font-weight: 600; white-space: pre-wrap;">${value}</td>
    </tr>`;

  const html = emailLayout({
    width: 520,
    heading: `Court map: ${esc(s.changeType)} #${s.id}`,
    intro: `Someone contributed on padelph.org/courts. Review it in ${link(adminLink, "Admin › Courts › Review queue")}.`,
    body: `
      <table style="width: 100%; border-collapse: collapse; margin: 24px 0;">
        ${row("Venue", esc(s.venueName) + (s.venueId ? ` <span style="color:#888;font-weight:400">(${esc(s.venueId)})</span>` : " <span style=\"color:#888;font-weight:400\">(new)</span>"))}
        ${row("Change", esc(s.changeType))}
        ${s.details ? row("Details", esc(s.details)) : ""}
        ${Object.entries(s.proposed ?? {}).map(([k, v]) => row(esc(k), esc(v || "(clear)"))).join("")}
        ${row("Source", s.sourceUrl ? esc(s.sourceUrl) : "—")}
        ${row("Contact", s.contact ? esc(s.contact) : "—")}
      </table>
      ${venueLink ? `<p>${link(venueLink, "Open the venue page")}</p>` : ""}`,
    footer: adminFooter("Links in this email were typed by the public; check before opening."),
  });

  const result = await sendEmail({ to, subject, html });
  if (!result.ok) {
    console.error("[email] notifyVenueSubmission failed:", result.error);
  }
}
