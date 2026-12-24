import { sendEmail, NOTIFICATIONS_EMAIL } from "../send";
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

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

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
  return `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; color: #1a1a1a;">
      <h2 style="margin-bottom: 4px;">Welcome to the league</h2>
      <p style="color: #555; margin-top: 0;">Hi ${escapeHtml(nickname)}, your membership has been approved.</p>

      <div style="border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin: 24px 0;">
        <p style="margin: 0 0 6px 0; color: #555; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em;">Starting rating</p>
        <p style="margin: 0; font-size: 28px; font-weight: 700; color: #1a1a1a;">${rating.toFixed(2)}</p>
        <p style="margin: 6px 0 0 0; color: #6b7280; font-size: 13px;">Set from the members who rated you. It moves with every match you play.</p>
      </div>

      <p style="color: #374151;">Sign in with <strong>${escapeHtml(email)}</strong> to see your dashboard, sign up for events and track your rating.</p>

      <a
        href="${dashboardUrl}"
        style="
          display: inline-block;
          background: #16a34a;
          color: #fff;
          text-decoration: none;
          padding: 12px 24px;
          border-radius: 6px;
          font-weight: 600;
        "
      >
        Go to your dashboard
      </a>

      <p style="margin-top: 32px; color: #aaa; font-size: 12px;">
        Padel League PH &mdash; ${NOTIFICATIONS_EMAIL}
      </p>
      <p style="margin-top: 4px; color: #aaa; font-size: 11px;">
        You're receiving this because you're a Padel League PH member.
        <a href="${unsubscribeAllUrl}" style="color: #aaa;">Unsubscribe</a>
      </p>
    </div>
  `;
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
