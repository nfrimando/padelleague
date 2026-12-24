import { sendEmail } from "../send";
import { emailLayout, detailsTable, panel, memberFooter, esc } from "../layout";
import { buildUnsubscribeUrl } from "../unsubscribeToken";
import { fetchPlayerPrefsMap } from "@/lib/notificationPreferences";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { SITE_URL } from "@/lib/siteConfig";

type PlayerInfo = {
  player_id: number;
  name: string | null;
  nickname: string | null;
  email: string | null;
  is_notifications_subscribed?: boolean | null;
};

type MatchUpdatedData = {
  matchId: number;
  dateLocal: string | null;
  timeLocal: string | null;
  venue: string | null;
  matchType: string | null;
  eventName: string | null;
  team1Players: [PlayerInfo, PlayerInfo];
  team2Players: [PlayerInfo, PlayerInfo];
};

export type NotifyResult = {
  sent: Array<{ player_id: number; displayName: string; email: string }>;
  skipped: Array<{ player_id: number; displayName: string; email: string | null; reason: "no_email" | "unsubscribed" | "opted_out" }>;
};

function displayName(p: PlayerInfo): string {
  return p.nickname ?? p.name ?? "Unknown";
}

function buildEmailHtml({
  recipient,
  recipientTeam,
  team1Players,
  team2Players,
  dateLocal,
  timeLocal,
  venue,
  matchType,
  eventName,
  dashboardUrl,
  unsubscribeScheduleUrl,
  unsubscribeAllUrl,
}: {
  recipient: PlayerInfo;
  recipientTeam: 1 | 2;
  team1Players: [PlayerInfo, PlayerInfo];
  team2Players: [PlayerInfo, PlayerInfo];
  dateLocal: string | null;
  timeLocal: string | null;
  venue: string | null;
  matchType: string | null;
  eventName: string | null;
  dashboardUrl: string;
  unsubscribeScheduleUrl: string;
  unsubscribeAllUrl: string;
}): string {
  const t1Name = `${displayName(team1Players[0])} & ${displayName(team1Players[1])}`;
  const t2Name = `${displayName(team2Players[0])} & ${displayName(team2Players[1])}`;
  const recipientDisplayName = displayName(recipient);
  const opponentTeam = recipientTeam === 1 ? t2Name : t1Name;

  return emailLayout({
    heading: "Match Updated",
    intro: `Hi ${esc(recipientDisplayName)}, the details for your match have been updated.`,
    body:
      detailsTable([
        ["Team 1", esc(t1Name)],
        ["Team 2", esc(t2Name)],
        dateLocal ? ["Date", `${esc(dateLocal)}${timeLocal ? ` at ${esc(timeLocal)}` : ""}`] : null,
        venue ? ["Venue", esc(venue)] : null,
        eventName ? ["Event", esc(eventName)] : null,
        matchType ? ["Format", esc(matchType.charAt(0).toUpperCase() + matchType.slice(1))] : null,
      ]) +
      panel({
        label: "Your Opponents",
        value: esc(opponentTeam),
        valueSize: 16,
        note: `Team ${recipientTeam === 1 ? 2 : 1}`,
      }),
    cta: { label: "Go to your dashboard", href: dashboardUrl },
    footer: memberFooter({
      unsubscribeUrl: unsubscribeScheduleUrl,
      label: "Unsubscribe from match schedule/update emails",
      allUrl: unsubscribeAllUrl,
    }),
  });
}

export async function notifyMatchUpdated(data: MatchUpdatedData): Promise<NotifyResult> {
  const { team1Players, team2Players } = data;
  const dashboardUrl = `${SITE_URL}/dashboard`;

  const t1n1 = displayName(team1Players[0]);
  const t1n2 = displayName(team1Players[1]);
  const t2n1 = displayName(team2Players[0]);
  const t2n2 = displayName(team2Players[1]);
  const datePart = data.dateLocal ? ` on ${data.dateLocal}` : "";
  const subject = `Padel League PH Match Updated${datePart} - ${t1n1} & ${t1n2} vs ${t2n1} & ${t2n2}`;

  const allPlayers: Array<{ player: PlayerInfo; team: 1 | 2 }> = [
    { player: team1Players[0], team: 1 },
    { player: team1Players[1], team: 1 },
    { player: team2Players[0], team: 2 },
    { player: team2Players[1], team: 2 },
  ];

  const playerIds = allPlayers.map(({ player }) => player.player_id);
  const supabase = getServerServiceClient();
  const prefsMap = await fetchPlayerPrefsMap(supabase, playerIds);

  const notifyResult: NotifyResult = { sent: [], skipped: [] };

  for (const { player, team } of allPlayers) {
    const dn = displayName(player);
    if (!player.email) {
      notifyResult.skipped.push({ player_id: player.player_id, displayName: dn, email: null, reason: "no_email" });
      continue;
    }
    if (player.is_notifications_subscribed === false) {
      notifyResult.skipped.push({ player_id: player.player_id, displayName: dn, email: player.email, reason: "unsubscribed" });
      continue;
    }
    if (prefsMap.get(player.player_id)?.match_scheduled === false) {
      notifyResult.skipped.push({ player_id: player.player_id, displayName: dn, email: player.email, reason: "opted_out" });
      continue;
    }

    const unsubscribeScheduleUrl = buildUnsubscribeUrl(player.player_id, "match_scheduled");
    const unsubscribeAllUrl = buildUnsubscribeUrl(player.player_id, "all");

    const html = buildEmailHtml({
      recipient: player,
      recipientTeam: team,
      team1Players: data.team1Players,
      team2Players: data.team2Players,
      dateLocal: data.dateLocal,
      timeLocal: data.timeLocal,
      venue: data.venue,
      matchType: data.matchType,
      eventName: data.eventName,
      dashboardUrl,
      unsubscribeScheduleUrl,
      unsubscribeAllUrl,
    });

    const result = await sendEmail({ to: player.email, subject, html });
    if (!result.ok) {
      console.error(`[email] notifyMatchUpdated failed for player_id=${player.player_id}:`, result.error);
    }
    notifyResult.sent.push({ player_id: player.player_id, displayName: dn, email: player.email });
  }

  return notifyResult;
}
