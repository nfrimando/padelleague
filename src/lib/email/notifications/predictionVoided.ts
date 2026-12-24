import { sendEmail } from "../send";
import { emailLayout, detailsTable, para, memberFooter, esc } from "../layout";
import { buildUnsubscribeUrl } from "../unsubscribeToken";
import { fetchPlayerPrefsMap } from "@/lib/notificationPreferences";
import { getServerServiceClient } from "@/app/api/_lib/supabase";
import { SITE_URL } from "@/lib/siteConfig";
import type { VoidedPredictor } from "@/lib/predictions/voidMatchPredictions";

type MatchContext = {
  matchId: number;
  dateLocal: string | null;
  team1Label: string;
  team2Label: string;
};

function displayName(p: VoidedPredictor): string {
  return p.nickname ?? p.name ?? "Player";
}

function buildEmailHtml({
  recipientName,
  team1Label,
  team2Label,
  dateLocal,
  matchesUrl,
  unsubscribePredictionsUrl,
  unsubscribeAllUrl,
}: {
  recipientName: string;
  team1Label: string;
  team2Label: string;
  dateLocal: string | null;
  matchesUrl: string;
  unsubscribePredictionsUrl: string;
  unsubscribeAllUrl: string;
}): string {
  const datePart = dateLocal ? ` on ${dateLocal}` : "";
  return emailLayout({
    heading: "Your Prediction Was Voided",
    intro: `Hi ${esc(recipientName)}, the roster for a match you predicted on has changed, so your pick has been cancelled.`,
    body:
      detailsTable([
        ["Match", `${esc(team1Label)} vs ${esc(team2Label)}${esc(datePart)}`],
        ["Reason", `<span style="font-weight: 400;">Roster change &mdash; one or more players were updated</span>`],
      ]) + para("You can see the updated lineup on the matches page."),
    cta: { label: "View matches", href: matchesUrl },
    footer: memberFooter({
      unsubscribeUrl: unsubscribePredictionsUrl,
      label: "Unsubscribe from prediction emails",
      allUrl: unsubscribeAllUrl,
    }),
  });
}

export async function notifyPredictionsVoided(
  predictors: VoidedPredictor[],
  match: MatchContext,
): Promise<void> {
  if (predictors.length === 0) return;

  const playerIds = predictors
    .map((p) => p.playerId)
    .filter((id): id is number => id !== null);

  const supabase = getServerServiceClient();
  const prefsMap = await fetchPlayerPrefsMap(supabase, playerIds);

  // Fetch master subscription status for all predictors
  const subMap = new Map<string, boolean>();
  if (playerIds.length > 0) {
    const { data: playerRows } = await supabase
      .from("players")
      .select("player_id,is_notifications_subscribed")
      .in("player_id", playerIds);
    for (const row of playerRows ?? []) {
      subMap.set(String(row.player_id), row.is_notifications_subscribed !== false);
    }
  }

  const matchesUrl = `${SITE_URL}/matches?view=feed`;
  const datePart = match.dateLocal ? ` on ${match.dateLocal}` : "";
  const matchLabel = `${match.team1Label} vs ${match.team2Label}${datePart}`;

  for (const predictor of predictors) {
    const dn = displayName(predictor);

    if (!predictor.email) continue;

    const masterSubscribed = predictor.playerId !== null
      ? subMap.get(String(predictor.playerId)) !== false
      : true;
    if (!masterSubscribed) continue;

    if (predictor.playerId !== null) {
      const prefs = prefsMap.get(predictor.playerId);
      if (prefs?.predictions === false) continue;
    }

    const subject = `Your pick on ${matchLabel} was voided — ${dn}`;

    const html = buildEmailHtml({
      recipientName: dn,
      team1Label: match.team1Label,
      team2Label: match.team2Label,
      dateLocal: match.dateLocal,
      matchesUrl,
      unsubscribePredictionsUrl: predictor.playerId !== null
        ? buildUnsubscribeUrl(predictor.playerId, "predictions")
        : matchesUrl,
      unsubscribeAllUrl: predictor.playerId !== null
        ? buildUnsubscribeUrl(predictor.playerId, "all")
        : matchesUrl,
    });

    const result = await sendEmail({ to: predictor.email, subject, html });
    if (!result.ok) {
      console.error(`[email] notifyPredictionsVoided failed for email=${predictor.email}:`, result.error);
    }
  }
}
