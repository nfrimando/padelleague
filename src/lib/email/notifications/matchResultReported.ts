import { sendEmail } from "../send";
import { emailLayout, detailsTable, panel, memberFooter, esc, para } from "../layout";
import { buildUnsubscribeUrl } from "../unsubscribeToken";
import { fetchPlayerPrefsMap } from "@/lib/notificationPreferences";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { SITE_URL } from "@/lib/siteConfig";
import type { NotifyResult } from "./matchScheduled";

type PlayerInfo = {
  player_id: number;
  name: string | null;
  nickname: string | null;
  email: string | null;
  is_notifications_subscribed?: boolean | null;
};

/**
 * - `reported`: a member posted a score; the other team is asked to confirm or dispute it.
 * - `disputed`: an opponent disputed the posted score; the reporting team is told.
 * - `rejected`: an admin rejected the posted score; the reporting team is told.
 */
export type MatchReportEmailKind = "reported" | "disputed" | "rejected";

export type MatchReportEmailData = {
  kind: MatchReportEmailKind;
  matchId: number;
  dateLocal: string | null;
  venue: string | null;
  team1Players: [PlayerInfo, PlayerInfo];
  team2Players: [PlayerInfo, PlayerInfo];
  sets: Array<{ team1Games: number; team2Games: number }>;
  /** Who posted (reported) or disputed (disputed). */
  actor: PlayerInfo | null;
  /** The team that gets the email. */
  recipientTeam: 1 | 2;
  note?: string | null;
};

const name = (p: PlayerInfo | null) => p?.nickname ?? p?.name ?? "A member";

const COPY: Record<MatchReportEmailKind, { heading: string; subject: string }> = {
  reported: { heading: "Confirm the score", subject: "Confirm the score" },
  disputed: { heading: "Score disputed", subject: "Score disputed" },
  rejected: { heading: "Score not accepted", subject: "Score not accepted" },
};

function intro(data: MatchReportEmailData, recipient: PlayerInfo): string {
  const hi = `Hi ${esc(name(recipient))}, `;
  if (data.kind === "reported") {
    return `${hi}${esc(name(data.actor))} posted the score of your match. It counts once you or your partner confirm it.`;
  }
  if (data.kind === "disputed") {
    return `${hi}${esc(name(data.actor))} disputed the score posted for your match. Post the correct score from your dashboard.`;
  }
  return `${hi}an organizer didn't accept the score posted for your match. Post the correct score from your dashboard.`;
}

/** Emails one team about a posted score. Respects the `match_results` preference. */
export async function notifyMatchReport(data: MatchReportEmailData): Promise<NotifyResult> {
  const t1 = `${name(data.team1Players[0])} & ${name(data.team1Players[1])}`;
  const t2 = `${name(data.team2Players[0])} & ${name(data.team2Players[1])}`;
  const score = data.sets.map((s) => `${s.team1Games}–${s.team2Games}`).join(", ");
  const datePart = data.dateLocal ? ` (${data.dateLocal})` : "";
  const subject = `${COPY[data.kind].subject}: ${t1} vs ${t2}${datePart}`;
  const dashboardUrl = `${SITE_URL}/dashboard#todo`;

  const recipients = data.recipientTeam === 1 ? data.team1Players : data.team2Players;
  const prefsMap = await fetchPlayerPrefsMap(
    getServerServiceClient(),
    recipients.map((p) => p.player_id),
  );
  const out: NotifyResult = { sent: [], skipped: [] };

  for (const player of recipients) {
    const dn = name(player);
    if (!player.email) {
      out.skipped.push({ player_id: player.player_id, displayName: dn, reason: "no_email" });
      continue;
    }
    if (player.is_notifications_subscribed === false) {
      out.skipped.push({ player_id: player.player_id, displayName: dn, reason: "unsubscribed" });
      continue;
    }
    if (prefsMap.get(player.player_id)?.match_results === false) {
      out.skipped.push({ player_id: player.player_id, displayName: dn, reason: "opted_out" });
      continue;
    }

    const html = emailLayout({
      heading: COPY[data.kind].heading,
      intro: intro(data, player),
      body:
        detailsTable([
          ["Team 1", esc(t1)],
          ["Team 2", esc(t2)],
          data.dateLocal ? ["Date", esc(data.dateLocal)] : null,
          data.venue ? ["Venue", esc(data.venue)] : null,
        ]) +
        panel({ label: "Posted score (team 1 – team 2)", value: esc(score), valueSize: 18 }) +
        (data.note ? para(`Note: ${esc(data.note)}`, { small: true }) : ""),
      cta: {
        label: data.kind === "reported" ? "Confirm or dispute" : "Go to your dashboard",
        href: dashboardUrl,
      },
      footer: memberFooter({
        unsubscribeUrl: buildUnsubscribeUrl(player.player_id, "match_results"),
        label: "Unsubscribe from match result emails",
        allUrl: buildUnsubscribeUrl(player.player_id, "all"),
      }),
    });

    const result = await sendEmail({ to: player.email, subject, html });
    if (!result.ok) {
      console.error(`[email] notifyMatchReport(${data.kind}) failed for player_id=${player.player_id}:`, result.error);
    }
    out.sent.push({ player_id: player.player_id, displayName: dn });
  }
  return out;
}
