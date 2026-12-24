import { sendEmail, NOTIFICATIONS_EMAIL } from "../send";
import { SITE_URL } from "@/lib/siteConfig";
import { escapeHtml } from "@/lib/courts/submission";

export type VenueEditEmail = {
  revisionId: number | null;
  kind: "create" | "edit" | "courts";
  venueId: string;
  venueName: string;
  /** Who made the edit (their sign-in email). Admin-only email, never shown on the site. */
  editor: string;
  /** Field → [before, after] as display text. */
  changes: [string, string, string][];
};

const KIND_LABEL: Record<VenueEditEmail["kind"], string> = { create: "new club", edit: "edit", courts: "courts edit" };

/**
 * Admin alert for a live community edit on the court map (the wiki). The edit is already on the
 * site; the admin can undo it in Admin › Courts › Recent edits. All user text is escaped.
 */
export async function notifyVenueEdit(e: VenueEditEmail): Promise<void> {
  const to = process.env.ADMIN_NOTIFICATION_EMAIL;
  if (!to) {
    console.warn("[email] ADMIN_NOTIFICATION_EMAIL is not set — skipping notification");
    return;
  }
  // Venue name + kind + revision id in the subject so Gmail never threads separate edits.
  const name = e.venueName.replace(/[\r\n]+/g, " ").slice(0, 80);
  const subject = `Court map ${KIND_LABEL[e.kind]}: ${name}${e.revisionId ? ` (#${e.revisionId})` : ""}`;
  const venueLink = `${SITE_URL}/courts/${encodeURIComponent(e.venueId)}`;
  const adminLink = `${SITE_URL}/admin?tab=COURTS`;
  const rows = e.changes
    .map(
      ([field, before, after]) => `
    <tr>
      <td style="padding: 6px 0; color: #555; width: 110px; vertical-align: top;">${escapeHtml(field)}</td>
      <td style="padding: 6px 0; vertical-align: top;">${before ? `<span style="color:#999;text-decoration:line-through;">${escapeHtml(before)}</span> → ` : ""}<b>${escapeHtml(after || "(cleared)")}</b></td>
    </tr>`,
    )
    .join("");

  const html = `
    <div style="font-family: sans-serif; max-width: 520px; margin: 0 auto; color: #1a1a1a;">
      <h2 style="margin-bottom: 4px;">Court map ${escapeHtml(KIND_LABEL[e.kind])}: ${escapeHtml(e.venueName)}</h2>
      <p style="color: #555; margin-top: 0;">
        ${escapeHtml(e.editor)} changed this on padelph.org/courts. It's live now.
        Undo or verify it in <a href="${adminLink}" style="color:#0891b2;">Admin › Courts › Recent edits</a>.
      </p>
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">${rows || `<tr><td style="color:#555">No field details.</td></tr>`}</table>
      <p><a href="${venueLink}" style="color:#0891b2;">Open the club page</a></p>
      <p style="margin-top: 32px; color: #aaa; font-size: 12px;">
        Padel League PH &mdash; ${NOTIFICATIONS_EMAIL}. Text in this email was typed by the public; check before opening links.
      </p>
    </div>
  `;

  const result = await sendEmail({ to, subject, html });
  if (!result.ok) console.error("[email] notifyVenueEdit failed:", result.error);
}
