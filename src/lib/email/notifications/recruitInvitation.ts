import { sendEmail } from "../send";
import { emailLayout, para, panel, memberFooter, esc } from "../layout";
import { buildUnsubscribeUrl } from "../unsubscribeToken";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { SITE_URL } from "@/lib/siteConfig";

type RecruitInvitationData = {
  referrerPlayerId: number;
  referrerEmail: string;
  referrerName: string | null;
  applicantName: string;
  assessmentId: number;
};

function buildEmailHtml({
  referrerName,
  applicantName,
  recruitUrl,
  unsubscribeAllUrl,
}: {
  referrerName: string;
  applicantName: string;
  recruitUrl: string;
  unsubscribeAllUrl: string;
}): string {
  return emailLayout({
    heading: "You've been named as a reference",
    intro: `Hi ${esc(referrerName)},`,
    body:
      para(
        `<strong>${esc(applicantName)}</strong> has applied to join Padel League PH and listed you as
        someone they've played with. We'd like you to assess their skill level so we can
        assign them an appropriate initial rating.`,
      ) +
      panel({ label: "New Recruit", value: esc(applicantName) }) +
      para(
        `Click below to compare them with a few players you know. It takes about a minute, and the
        rating it produces stays hidden from you.`,
      ),
    cta: { label: `Assess ${esc(applicantName)}`, href: recruitUrl },
    footer: memberFooter({ unsubscribeUrl: unsubscribeAllUrl }),
  });
}

export async function notifyRecruitInvitation(data: RecruitInvitationData): Promise<void> {
  const { referrerPlayerId, referrerEmail, referrerName, applicantName, assessmentId } = data;

  const supabase = getServerServiceClient();
  const { data: player } = await supabase
    .from("players")
    .select("is_notifications_subscribed")
    .eq("player_id", referrerPlayerId)
    .maybeSingle();

  if (player?.is_notifications_subscribed === false) return;

  const { data: prefRow } = await supabase
    .from("player_notification_preferences")
    .select("subscribed")
    .eq("player_id", referrerPlayerId)
    .eq("notif_type", "recruit_invitation")
    .maybeSingle();

  if (prefRow?.subscribed === false) return;

  const displayName = referrerName ?? "Member";
  const recruitUrl = `${SITE_URL}/assess/${assessmentId}`;
  const unsubscribeAllUrl = buildUnsubscribeUrl(referrerPlayerId, "all");

  const subject = `Padel League PH – Assess New Recruit: ${applicantName}`;
  const html = buildEmailHtml({
    referrerName: displayName,
    applicantName,
    recruitUrl,
    unsubscribeAllUrl,
  });

  const result = await sendEmail({ to: referrerEmail, subject, html });
  if (!result.ok) {
    console.error(
      `[email] notifyRecruitInvitation failed for referrer_id=${referrerPlayerId}:`,
      result.error,
    );
  }
}
