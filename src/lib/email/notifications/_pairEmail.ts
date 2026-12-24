import { sendEmail } from "../send";
import { emailLayout, memberFooter, esc } from "../layout";
import { buildUnsubscribeUrl } from "../unsubscribeToken";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { SITE_URL } from "@/lib/siteConfig";

/**
 * Shared plumbing for the four partner-invite emails. They differ only in heading,
 * body and subject, so the preference gate and the HTML shell live here rather than
 * being copied four times.
 *
 * All four are gated on the `partner_invite` notification type, so a player can mute
 * pairing mail without losing signup-status mail.
 *
 * `bodyHtml` is trusted markup: callers escape names inside it with `esc`.
 */

const NOTIF_TYPE = "partner_invite";

export function displayName(
  name: string | null,
  nickname: string | null,
  fallback = "there",
): string {
  return nickname ?? name ?? fallback;
}

function buildEmailHtml({
  heading,
  recipientName,
  bodyHtml,
  ctaLabel,
  ctaUrl,
  unsubscribeUrl,
}: {
  heading: string;
  recipientName: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  unsubscribeUrl: string;
}): string {
  return emailLayout({
    heading: esc(heading),
    intro: `Hi ${esc(recipientName)},`,
    body: bodyHtml,
    cta: { label: esc(ctaLabel), href: ctaUrl },
    footer: memberFooter({ unsubscribeUrl }),
  });
}

/** Returns false when the recipient has opted out of this category of pairing mail. */
async function isSubscribed(playerId: number): Promise<boolean> {
  const supabase = getServerServiceClient();

  const { data: player } = await supabase
    .from("players")
    .select("is_notifications_subscribed")
    .eq("player_id", playerId)
    .maybeSingle();

  if (player?.is_notifications_subscribed === false) return false;

  const { data: prefRow } = await supabase
    .from("player_notification_preferences")
    .select("subscribed")
    .eq("player_id", playerId)
    .eq("notif_type", NOTIF_TYPE)
    .maybeSingle();

  return prefRow?.subscribed !== false;
}

export async function sendPairEmail({
  notifierName,
  playerId,
  playerEmail,
  recipientName,
  subject,
  heading,
  bodyHtml,
  ctaLabel,
  eventId,
}: {
  notifierName: string;
  playerId: number;
  playerEmail: string;
  recipientName: string;
  subject: string;
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  /** Event the CTA links to (the site home when absent). */
  eventId?: number;
}): Promise<void> {
  if (!(await isSubscribed(playerId))) return;

  const html = buildEmailHtml({
    heading,
    recipientName,
    bodyHtml,
    ctaLabel,
    ctaUrl: eventId != null ? `${SITE_URL}/events/${eventId}` : SITE_URL,
    unsubscribeUrl: buildUnsubscribeUrl(playerId, NOTIF_TYPE),
  });

  const result = await sendEmail({ to: playerEmail, subject, html });
  if (!result.ok) {
    console.error(`[email] ${notifierName} failed for player_id=${playerId}:`, result.error);
  }
}
