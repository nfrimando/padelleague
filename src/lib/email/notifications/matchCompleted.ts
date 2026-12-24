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

type MatchCompletedData = {
  matchId: number;
  dateLocal: string | null;
  timeLocal: string | null;
  venue: string | null;
  team1Players: [PlayerInfo, PlayerInfo];
  team2Players: [PlayerInfo, PlayerInfo];
  sets: Array<{ team_1_games: number; team_2_games: number }>;
  ratings: Array<{
    player_id: number;
    rating_pre: number;
    rating_post: number;
    result: "win" | "loss";
  }>;
  winnerTeam: 1 | 2;
};

function displayName(p: PlayerInfo): string {
  return p.nickname ?? p.name ?? "Unknown";
}

function formatRating(n: number): string {
  return n.toFixed(2);
}

function formatDelta(delta: number): string {
  return (delta >= 0 ? "+" : "") + delta.toFixed(2);
}

function buildScoreLabel(sets: Array<{ team_1_games: number; team_2_games: number }>): string {
  return sets.map((s) => `${s.team_1_games}–${s.team_2_games}`).join(", ");
}

export function buildEmailHtml({
  recipient,
  recipientTeam,
  team1Players,
  team2Players,
  sets,
  rating,
  dateLocal,
  timeLocal,
  venue,
  dashboardUrl,
  unsubscribeMatchUrl,
  unsubscribeAllUrl,
}: {
  recipient: PlayerInfo;
  recipientTeam: 1 | 2;
  team1Players: [PlayerInfo, PlayerInfo];
  team2Players: [PlayerInfo, PlayerInfo];
  sets: Array<{ team_1_games: number; team_2_games: number }>;
  rating: { rating_pre: number; rating_post: number; result: "win" | "loss" };
  dateLocal: string | null;
  timeLocal: string | null;
  venue: string | null;
  dashboardUrl: string;
  unsubscribeMatchUrl: string;
  unsubscribeAllUrl: string;
}): string {
  const isWin = rating.result === "win";
  const resultLabel = isWin ? "Win" : "Loss";
  const resultColor = isWin ? "#16a34a" : "#dc2626";

  const delta = rating.rating_post - rating.rating_pre;
  const ratingLine = `${formatRating(rating.rating_pre)} → ${formatRating(rating.rating_post)} (${formatDelta(delta)})`;

  const scoreLabel = buildScoreLabel(sets);
  const t1Name = `${displayName(team1Players[0])} & ${displayName(team1Players[1])}`;
  const t2Name = `${displayName(team2Players[0])} & ${displayName(team2Players[1])}`;
  const recipientDisplayName = displayName(recipient);

  return emailLayout({
    heading: "Match Results",
    intro: `Hi ${esc(recipientDisplayName)}, your match has been recorded.`,
    body:
      detailsTable([
        ["Team 1", esc(t1Name)],
        ["Team 2", esc(t2Name)],
        [
          "Score",
          `${scoreLabel} <span style="color: #888; font-weight: 400; font-size: 13px;">(Team 1 / Team 2)</span>`,
        ],
        dateLocal ? ["Date", `${esc(dateLocal)}${timeLocal ? ` at ${esc(timeLocal)}` : ""}`] : null,
        venue ? ["Venue", esc(venue)] : null,
      ]) +
      panel({
        label: "Your Result",
        value: resultLabel,
        valueSize: 28,
        valueColor: resultColor,
        note: `${ratingLine} &middot; Team ${recipientTeam}`,
      }),
    cta: { label: "Go to your dashboard", href: dashboardUrl },
    footer: memberFooter({
      unsubscribeUrl: unsubscribeMatchUrl,
      label: "Unsubscribe from match result emails",
      allUrl: unsubscribeAllUrl,
    }),
  });
}

export type NotifyResult = {
  sent: Array<{ player_id: number; displayName: string; email: string }>;
  skipped: Array<{ player_id: number; displayName: string; email: string | null; reason: "no_email" | "unsubscribed" | "opted_out" }>;
};

export async function notifyMatchCompleted(data: MatchCompletedData): Promise<NotifyResult> {
  const { team1Players, team2Players } = data;
  const dashboardUrl = `${SITE_URL}/dashboard`;

  const t1n1 = displayName(team1Players[0]);
  const t1n2 = displayName(team1Players[1]);
  const t2n1 = displayName(team2Players[0]);
  const t2n2 = displayName(team2Players[1]);
  const subject = `Padel League PH Match Results - ${t1n1} & ${t1n2} vs ${t2n1} & ${t2n2}`;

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
    if (prefsMap.get(player.player_id)?.match_results === false) {
      notifyResult.skipped.push({ player_id: player.player_id, displayName: dn, email: player.email, reason: "opted_out" });
      continue;
    }

    const rating = data.ratings.find((r) => r.player_id === player.player_id);
    if (!rating) {
      console.warn(`[email] notifyMatchCompleted: no rating found for player_id=${player.player_id}, skipping`);
      notifyResult.skipped.push({ player_id: player.player_id, displayName: dn, email: player.email, reason: "opted_out" });
      continue;
    }

    const unsubscribeMatchUrl = buildUnsubscribeUrl(player.player_id, "match_results");
    const unsubscribeAllUrl = buildUnsubscribeUrl(player.player_id, "all");

    const html = buildEmailHtml({
      recipient: player,
      recipientTeam: team,
      team1Players: data.team1Players,
      team2Players: data.team2Players,
      sets: data.sets,
      rating,
      dateLocal: data.dateLocal,
      timeLocal: data.timeLocal,
      venue: data.venue,
      dashboardUrl,
      unsubscribeMatchUrl,
      unsubscribeAllUrl,
    });

    const result = await sendEmail({ to: player.email, subject, html });
    if (!result.ok) {
      console.error(`[email] notifyMatchCompleted failed for player_id=${player.player_id}:`, result.error);
    }
    notifyResult.sent.push({ player_id: player.player_id, displayName: dn, email: player.email });
  }

  return notifyResult;
}
