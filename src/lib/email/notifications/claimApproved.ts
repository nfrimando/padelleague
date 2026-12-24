import { sendEmail } from "../send";
import { emailLayout, para, panel, memberFooter, esc } from "../layout";
import { buildUnsubscribeUrl } from "../unsubscribeToken";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { SITE_URL } from "@/lib/siteConfig";

type ClaimApprovedData = {
  playerId: number;
  playerName: string | null;
  playerNickname: string | null;
  claimedByEmail: string;
  claimedByName: string | null;
};

function displayName(name: string | null, nickname: string | null): string {
  return nickname ?? name ?? "Player";
}

function buildEmailHtml({
  recipientName,
  profileDisplayName,
  profileUrl,
  unsubscribeAllUrl,
}: {
  recipientName: string;
  profileDisplayName: string;
  profileUrl: string;
  unsubscribeAllUrl: string;
}): string {
  return emailLayout({
    heading: "Profile Approved",
    intro: `Hi ${esc(recipientName)}, your profile claim has been reviewed and approved.`,
    body:
      panel({ label: "Profile Linked", value: esc(profileDisplayName) }) +
      para("You can now log in and view your match history, ratings, and stats on your profile."),
    cta: { label: "View your profile", href: profileUrl },
    footer: memberFooter({ unsubscribeUrl: unsubscribeAllUrl }),
  });
}

export async function notifyClaimApproved(data: ClaimApprovedData): Promise<void> {
  const { playerId, playerName, playerNickname, claimedByEmail, claimedByName } = data;

  const supabase = getServerServiceClient();
  const { data: player } = await supabase
    .from("players")
    .select("is_notifications_subscribed")
    .eq("player_id", playerId)
    .maybeSingle();

  if (player?.is_notifications_subscribed === false) return;

  const profileDisplayName = displayName(playerName, playerNickname);
  const recipientName = claimedByName ?? profileDisplayName;
  const profileUrl = `${SITE_URL}/players/${playerId}`;
  const unsubscribeAllUrl = buildUnsubscribeUrl(playerId, "all");

  const subject = `Your Padel League PH profile has been approved, ${recipientName}!`;
  const html = buildEmailHtml({ recipientName, profileDisplayName, profileUrl, unsubscribeAllUrl });

  const result = await sendEmail({ to: claimedByEmail, subject, html });
  if (!result.ok) {
    console.error(`[email] notifyClaimApproved failed for player_id=${playerId}:`, result.error);
  }
}
