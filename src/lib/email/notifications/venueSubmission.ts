import { sendEmail, NOTIFICATIONS_EMAIL } from "../send";
import { SITE_URL } from "@/lib/siteConfig";
import { escapeHtml } from "@/lib/courts/submission";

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

  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; color: #1a1a1a;">
      <h2 style="margin-bottom: 4px;">Court map: ${escapeHtml(s.changeType)} #${s.id}</h2>
      <p style="color: #555; margin-top: 0;">Someone contributed on padelph.org/courts. Review it in <a href="${adminLink}" style="color:#0891b2;">Admin › Courts › Review queue</a>.</p>
      <table style="width: 100%; border-collapse: collapse; margin: 24px 0;">
        ${row("Venue", escapeHtml(s.venueName) + (s.venueId ? ` <span style="color:#888;font-weight:400">(${escapeHtml(s.venueId)})</span>` : " <span style=\"color:#888;font-weight:400\">(new)</span>"))}
        ${row("Change", escapeHtml(s.changeType))}
        ${s.details ? row("Details", escapeHtml(s.details)) : ""}
        ${Object.entries(s.proposed ?? {}).map(([k, v]) => row(escapeHtml(k), escapeHtml(v || "(clear)"))).join("")}
        ${row("Source", s.sourceUrl ? escapeHtml(s.sourceUrl) : "—")}
        ${row("Contact", s.contact ? escapeHtml(s.contact) : "—")}
      </table>
      ${venueLink ? `<p><a href="${venueLink}" style="color:#0891b2;">Open the venue page</a></p>` : ""}
      <p style="margin-top: 32px; color: #aaa; font-size: 12px;">
        Padel League PH &mdash; ${NOTIFICATIONS_EMAIL}. Links in this email were typed by the public; check before opening.
      </p>
    </div>
  `;

  const result = await sendEmail({ to, subject, html });
  if (!result.ok) {
    console.error("[email] notifyVenueSubmission failed:", result.error);
  }
}
