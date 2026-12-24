import { sendEmail } from "../send";
import { emailLayout, para, memberFooter, esc } from "../layout";
import { buildUnsubscribeUrl } from "../unsubscribeToken";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { SITE_URL } from "@/lib/siteConfig";

type SignupPaidConfirmedData = {
  playerId: number;
  playerEmail: string;
  playerName: string | null;
  playerNickname: string | null;
  eventId: number;
  eventName: string | null;
};

function displayName(name: string | null, nickname: string | null): string {
  return nickname ?? name ?? "there";
}

function buildEmailHtml({
  recipientName,
  eventName,
  eventUrl,
  unsubscribeUrl,
}: {
  recipientName: string;
  eventName: string;
  eventUrl: string;
  unsubscribeUrl: string;
}): string {
  return emailLayout({
    heading: "Payment Confirmed",
    intro: `Hi ${esc(recipientName)},`,
    body: para(`You have successfully paid and signed up for <strong>${esc(eventName)}</strong>.`),
    cta: { label: "View event", href: eventUrl },
    footer: memberFooter({ unsubscribeUrl }),
  });
}

export async function notifySignupPaidConfirmed(data: SignupPaidConfirmedData): Promise<void> {
  const { playerId, playerEmail, playerName, playerNickname, eventId, eventName } = data;

  const supabase = getServerServiceClient();
  const { data: player } = await supabase
    .from("players")
    .select("is_notifications_subscribed")
    .eq("player_id", playerId)
    .maybeSingle();

  if (player?.is_notifications_subscribed === false) return;

  const { data: prefRow } = await supabase
    .from("player_notification_preferences")
    .select("subscribed")
    .eq("player_id", playerId)
    .eq("notif_type", "signup_status")
    .maybeSingle();

  if (prefRow?.subscribed === false) return;

  const recipientName = displayName(playerName, playerNickname);
  const resolvedEventName = eventName ?? "the event";
  const eventUrl = `${SITE_URL}/events/${eventId}`;
  const unsubscribeUrl = buildUnsubscribeUrl(playerId, "signup_status");

  const subject = `You're confirmed for ${resolvedEventName}`;
  const html = buildEmailHtml({
    recipientName,
    eventName: resolvedEventName,
    eventUrl,
    unsubscribeUrl,
  });

  const result = await sendEmail({ to: playerEmail, subject, html });
  if (!result.ok) {
    console.error(`[email] notifySignupPaidConfirmed failed for player_id=${playerId}:`, result.error);
  }
}
