import { NOTIFICATIONS_EMAIL } from "./send";

/**
 * The one HTML shell for every email (CLAUDE.md email rules): a 480px card, a green call to
 * action and a grey footer. Player emails end with `memberFooter` (the unsubscribe one-liner);
 * admin notices end with `adminFooter`.
 *
 * Everything a user typed (names, nicknames, event and venue names, notes) goes through `esc`.
 * Subjects are plain text and are not escaped.
 */

const COLOR = {
  text: "#1a1a1a",
  muted: "#555",
  body: "#374151",
  note: "#6b7280",
  faint: "#aaa",
  border: "#e5e7eb",
  green: "#16a34a",
  link: "#0891b2",
};

/** HTML-escape a value for an email body or attribute. */
export function esc(value: unknown): string {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

/** A body paragraph. `html` is trusted markup: escape user text inside it. */
export function para(html: string, { small = false }: { small?: boolean } = {}): string {
  return small
    ? `<p style="color: ${COLOR.note}; font-size: 13px;">${html}</p>`
    : `<p style="color: ${COLOR.body};">${html}</p>`;
}

/** A plain link in the body. */
export function link(href: string, label: string): string {
  return `<a href="${esc(href)}" style="color: ${COLOR.link};">${label}</a>`;
}

/** Label / value rows (match details, admin facts). Values are trusted markup; null rows are skipped. */
export function detailsTable(rows: Array<[label: string, valueHtml: string] | null | false>): string {
  const body = rows
    .filter((r): r is [string, string] => Array.isArray(r))
    .map(
      ([label, value], i) => `
      <tr>
        <td style="padding: 8px 0; color: ${COLOR.muted};${i === 0 ? " width: 140px;" : ""} vertical-align: top;">${label}</td>
        <td style="padding: 8px 0; font-weight: 600;">${value}</td>
      </tr>`,
    )
    .join("");
  return `<table style="width: 100%; border-collapse: collapse; margin: 24px 0;">${body}</table>`;
}

/** A bordered highlight box: small caps label, a big value, an optional note under it. */
export function panel({
  label,
  value,
  note,
  valueSize = 20,
  valueColor = COLOR.text,
}: {
  label: string;
  value: string;
  note?: string;
  valueSize?: number;
  valueColor?: string;
}): string {
  return `
      <div style="border: 1px solid ${COLOR.border}; border-radius: 8px; padding: 16px; margin: 24px 0;">
        <p style="margin: 0 0 6px 0; color: ${COLOR.muted}; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em;">${label}</p>
        <p style="margin: 0; font-size: ${valueSize}px; font-weight: 700; color: ${valueColor};">${value}</p>
        ${note ? `<p style="margin: 6px 0 0 0; color: ${COLOR.note}; font-size: 13px;">${note}</p>` : ""}
      </div>`;
}

/** The player-email footer: the unsubscribe one-liner, plus an optional "all emails" link. */
export function memberFooter({
  unsubscribeUrl,
  label = "Unsubscribe",
  allUrl,
}: {
  unsubscribeUrl: string;
  /** e.g. "Unsubscribe from match result emails" when `allUrl` is also given. */
  label?: string;
  allUrl?: string;
}): string {
  const all = allUrl
    ? ` &nbsp;&middot;&nbsp; <a href="${esc(allUrl)}" style="color: ${COLOR.faint};">Unsubscribe from all emails</a>`
    : "";
  return `
      <p style="margin-top: 32px; color: ${COLOR.faint}; font-size: 12px;">
        Padel League PH &mdash; ${NOTIFICATIONS_EMAIL}
      </p>
      <p style="margin-top: 4px; color: ${COLOR.faint}; font-size: 11px;">
        You're receiving this because you're a Padel League PH member.
        <a href="${esc(unsubscribeUrl)}" style="color: ${COLOR.faint};">${label}</a>${all}
      </p>`;
}

/** The admin-notice footer (no unsubscribe: these go to the organizers). */
export function adminFooter(note?: string): string {
  return `
      <p style="margin-top: 32px; color: ${COLOR.faint}; font-size: 12px;">
        Padel League PH &mdash; ${NOTIFICATIONS_EMAIL}${note ? `. ${note}` : ""}
      </p>`;
}

/**
 * A whole email. `intro` is the grey line under the heading (e.g. "Hi Qoqo, …"); `body` and
 * `intro` are trusted markup, so escape user text inside them.
 */
export function emailLayout({
  heading,
  intro,
  body,
  cta,
  footer,
  width = 480,
}: {
  heading: string;
  intro?: string;
  body: string;
  cta?: { label: string; href: string };
  footer: string;
  width?: number;
}): string {
  const button = cta
    ? `
      <a
        href="${esc(cta.href)}"
        style="
          display: inline-block;
          background: ${COLOR.green};
          color: #fff;
          text-decoration: none;
          padding: 12px 24px;
          border-radius: 6px;
          font-weight: 600;
        "
      >
        ${cta.label}
      </a>`
    : "";
  return `
    <div style="font-family: sans-serif; max-width: ${width}px; margin: 0 auto; color: ${COLOR.text};">
      <h2 style="margin-bottom: 4px;">${heading}</h2>
      ${intro ? `<p style="color: ${COLOR.muted}; margin-top: 0;">${intro}</p>` : ""}
      ${body}
      ${button}
      ${footer}
    </div>
  `;
}
