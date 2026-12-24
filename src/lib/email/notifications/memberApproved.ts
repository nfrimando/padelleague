import { sendEmail } from "../send";
import { emailLayout, para, panel, memberFooter, esc } from "../layout";
import { buildUnsubscribeUrl } from "../unsubscribeToken";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { SITE_URL } from "@/lib/siteConfig";

type MemberApprovedData = {
  playerId: number;
  name: string;
  nickname: string;
  email: string;
  /** The starting rating the admins approved. */
  rating: number;
};

function buildEmailHtml({
  nickname,
  email,
  rating,
  dashboardUrl,
  unsubscribeAllUrl,
}: {
  nickname: string;
  email: string;
  rating: number;
  dashboardUrl: string;
  unsubscribeAllUrl: string;
}): string {
  return emailLayout({
    heading: "Welcome to the league",
    intro: `Hi ${esc(nickname)}, your membership has been approved.`,
    body:
      panel({
        label: "Starting rating",
        value: rating.toFixed(2),
        valueSize: 28,
        note: "Set from the members who rated you. It moves with every match you play.",
      }) +
      para(
        `Sign in with <strong>${esc(email)}</strong> to see your dashboard, sign up for events and track your rating.`,
      ),
    cta: { label: "Go to your dashboard", href: dashboardUrl },
    footer: memberFooter({ unsubscribeUrl: unsubscribeAllUrl }),
  });
}

/** Welcome a newly approved applicant, with their starting rating. */
export async function notifyMemberApproved(data: MemberApprovedData): Promise<void> {
  const { playerId, nickname, email, rating } = data;

  const supabase = getServerServiceClient();
  const { data: player } = await supabase
    .from("players")
    .select("is_notifications_subscribed")
    .eq("player_id", playerId)
    .maybeSingle();
  if (player?.is_notifications_subscribed === false) return;

  const subject = `Welcome to Padel League PH, ${nickname}!`;
  const html = buildEmailHtml({
    nickname,
    email,
    rating,
    dashboardUrl: `${SITE_URL}/dashboard`,
    unsubscribeAllUrl: buildUnsubscribeUrl(playerId, "all"),
  });

  const result = await sendEmail({ to: email, subject, html });
  if (!result.ok) {
    console.error(`[email] notifyMemberApproved failed for player_id=${playerId}:`, result.error);
  }
}
