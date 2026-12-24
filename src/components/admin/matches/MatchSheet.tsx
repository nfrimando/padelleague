"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { invalidateMatchCaches, useMatchDetails } from "@/lib/useMatchIndex";
import { invalidatePlayerCards } from "@/lib/usePlayerCards";
import type { MatchWithTeams } from "@/lib/types";
import { StepActions, StepNav, StepPanel, nextStep, useStep, type Step } from "../steps";
import { Button, Chip, ConfirmButton, Notice, Segmented, Sheet, adminFetch, errorMessage } from "../ui";
import { playerLabel, useEventOptions, usePlayerOptions, useVenueNames } from "../useAdminLookups";
import { LineupPicker, isFull, type Slots } from "./LineupPicker";
import { MatchDetailsFields, detailsPayload, type MatchDetails } from "./MatchDetailsFields";
import { ScoreGrid } from "./ScoreGrid";
import { EMPTY_SETS, matchTypeLabel, parseScore, scoreBlocker, todayLocal, type SetDraft } from "./matchForm";
import { formatMatchDate, statusTone } from "./matchDisplay";

type Team = MatchWithTeams["teams"][number];
type StepKey = "result" | "details" | "players" | "outcome";

function teamOf(match: MatchWithTeams, n: 1 | 2): Team | undefined {
  return match.teams.find((t) => t.team_number === n);
}

function slotsOf(match: MatchWithTeams): Slots {
  const t1 = teamOf(match, 1);
  const t2 = teamOf(match, 2);
  const id = (p: { player_id: number | string } | null | undefined) => (p ? String(p.player_id) : null);
  return [id(t1?.player_1), id(t1?.player_2), id(t2?.player_1), id(t2?.player_2)];
}

function detailsOf(match: MatchWithTeams): MatchDetails {
  return {
    date: match.date_local ?? "",
    time: match.time_local?.slice(0, 5) ?? "",
    venue: match.venue ?? "",
    eventId: match.event_id ? String(match.event_id) : "",
    type: match.type ?? "duel",
    youtube: match.youtube_link ?? "",
  };
}

/** A member-posted score (GET /api/admin/matches/[id]/report). */
type AdminReport = {
  sets: Array<{ team1Games: number; team2Games: number }>;
  status: "pending" | "disputed";
  reportedTeam: 1 | 2;
  reportedByPlayerId: number | null;
  note: string | null;
  createdAt: string;
};

function draftsOfReport(report: AdminReport): SetDraft[] {
  return EMPTY_SETS.map((empty, i) =>
    report.sets[i] ? { a: String(report.sets[i].team1Games), b: String(report.sets[i].team2Games) } : empty,
  );
}

function draftsOf(match: MatchWithTeams): SetDraft[] {
  const sets = (match.sets ?? []).slice().sort((a, b) => a.set_number - b.set_number);
  return EMPTY_SETS.map((empty, i) =>
    sets[i] ? { a: String(sets[i].team_1_games), b: String(sets[i].team_2_games) } : empty,
  );
}

/** One match: enter or edit its result, change details or players, forfeit, cancel or delete. */
export function MatchSheet({
  matchId,
  onClose,
  onDone,
}: {
  matchId: number;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const ids = useMemo(() => [matchId], [matchId]);
  const { matches, loading, error: loadError } = useMatchDetails(ids);
  const match = matches.find((m) => Number(m.match_id) === matchId) ?? null;

  return (
    <Sheet
      open
      onClose={onClose}
      title={match ? `${teamLabel(match, 1)} vs ${teamLabel(match, 2)}` : `Match #${matchId}`}
      subtitle={
        match ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Chip tone={statusTone(match)}>{match.status}</Chip>
            <span>{formatMatchDate(match.date_local, match.time_local)}</span>
            {match.venue && <span>· {match.venue}</span>}
            <span>· {matchTypeLabel(match.type)}</span>
          </span>
        ) : undefined
      }
    >
      {loadError && <Notice tone="error">{loadError}</Notice>}
      {!match && loading && <p className="text-sm text-slate-400">Loading match…</p>}
      {!match && !loading && !loadError && <Notice tone="error">Match #{matchId} wasn&apos;t found.</Notice>}
      {match && <MatchEditor key={`${match.match_id}-${match.status}`} match={match} onDone={onDone} />}
    </Sheet>
  );
}

function teamLabel(match: MatchWithTeams, n: 1 | 2): string {
  const t = teamOf(match, n);
  return `${playerLabel(t?.player_1)} & ${playerLabel(t?.player_2)}`;
}

function MatchEditor({ match, onDone }: { match: MatchWithTeams; onDone: (message: string) => void }) {
  const matchId = Number(match.match_id);
  const { options: players, byId, ratingOf } = usePlayerOptions();
  const { options: eventOptions } = useEventOptions();
  const venueNames = useVenueNames();

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<SetDraft[]>(() =>
    match.status === "completed" ? draftsOf(match) : EMPTY_SETS,
  );
  const [details, setDetails] = useState<MatchDetails>(() => detailsOf(match));
  const [slots, setSlots] = useState<Slots>(() => slotsOf(match));
  const [forfeitWinner, setForfeitWinner] = useState<"1" | "2" | "">("");

  // ── Member-made: who added it, and a posted score awaiting confirmation ──
  const [createdBy, setCreatedBy] = useState<number | null>(null);
  const [report, setReport] = useState<AdminReport | null>(null);
  useEffect(() => {
    let active = true;
    adminFetch<{ createdByPlayerId: number | null; report: AdminReport | null }>(`/api/admin/matches/${matchId}/report`)
      .then((r) => {
        if (!active) return;
        setCreatedBy(r.createdByPlayerId);
        setReport(r.report);
        // Prefill the score grid with the posted score, unless the admin already typed one.
        if (r.report && match.status === "scheduled") {
          const posted = draftsOfReport(r.report);
          setDrafts((d) => (JSON.stringify(d) === JSON.stringify(EMPTY_SETS) ? posted : d));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [matchId, match.status]);
  const nameOf = (id: number | null) => (id === null ? "a member" : playerLabel(byId.get(String(id))));

  const original = useMemo(() => detailsOf(match), [match]);
  const originalSlots = useMemo(() => slotsOf(match), [match]);
  const detailsChanged = JSON.stringify(details) !== JSON.stringify(original);
  const slotsChanged = JSON.stringify(slots) !== JSON.stringify(originalSlots);

  const lineup = isFull(originalSlots)
    ? ([
        [originalSlots[0], originalSlots[1]],
        [originalSlots[2], originalSlots[3]],
      ] as [[string, string], [string, string]])
    : null;
  const teamNames: [string, string] = [teamLabel(match, 1), teamLabel(match, 2)];
  const score = useMemo(() => parseScore(drafts), [drafts]);

  const isScheduled = match.status === "scheduled";
  const isCompleted = match.status === "completed";
  const hasResult = isCompleted || match.status === "forfeit";
  const isPast = !!match.date_local && match.date_local <= todayLocal();

  // ── Completed: can the score still be edited? ──
  const [revise, setRevise] = useState<{ eligible: boolean; reason?: string } | null>(null);
  const [editingScore, setEditingScore] = useState(false);
  const [recordedPre, setRecordedPre] = useState<Map<string, number>>(new Map());

  useEffect(() => {
    if (!isCompleted) return;
    let active = true;
    adminFetch<{ eligible: boolean; reason?: string }>(`/api/admin/matches/${matchId}/revise`)
      .then((r) => active && setRevise(r))
      .catch((err) => active && setRevise({ eligible: false, reason: errorMessage(err) }));
    // Preview a revision from the ratings the players had going into this match.
    void supabase
      .from("match_player_ratings")
      .select("player_id,rating_pre,formula_name")
      .eq("match_id", matchId)
      .eq("formula_name", "v3")
      .then(({ data }) => {
        if (active) setRecordedPre(new Map((data ?? []).map((r) => [String(r.player_id), Number(r.rating_pre)])));
      });
    return () => {
      active = false;
    };
  }, [isCompleted, matchId]);

  const preRatingOf = useCallback(
    (id: string) => (isCompleted ? (recordedPre.get(id) ?? null) : ratingOf(id)),
    [isCompleted, recordedPre, ratingOf],
  );

  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /** A final action (result, forfeit, cancel, delete): closes the sheet with a message. */
  const run = async (key: string, fn: () => Promise<string>) => {
    setBusy(key);
    setError(null);
    try {
      const message = await fn();
      invalidateMatchCaches([matchId]);
      onDone(message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  /** A category save (details, players): stays open, reloads the match, optionally moves on. */
  const runStep = async (key: string, thenNext: boolean, fn: () => Promise<string>) => {
    setBusy(key);
    setError(null);
    setMsg(null);
    try {
      const message = await fn();
      invalidateMatchCaches([matchId]);
      setMsg({ ok: true, text: message });
      if (thenNext && next) go(next.key);
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  };

  const saveResult = () =>
    run("result", async () => {
      await adminFetch(`/api/admin/matches/${matchId}/update`, "PATCH", {
        status: "completed",
        ...(detailsChanged ? detailsPayload(details) : {}),
        sets: score.sets,
      });
      invalidatePlayerCards();
      return "Result saved. Ratings updated and players emailed.";
    });

  const saveRevision = () =>
    run("revise", async () => {
      await adminFetch(`/api/admin/matches/${matchId}/revise`, "PATCH", { sets: score.sets });
      invalidatePlayerCards();
      return "Score corrected. Ratings recalculated and players emailed.";
    });

  const saveDetails = (thenNext: boolean) =>
    runStep("details", thenNext, async () => {
      await adminFetch(`/api/admin/matches/${matchId}/update`, "PATCH", {
        status: match.status,
        ...detailsPayload(details),
        ...(match.status === "forfeit" ? { forfeitWinnerTeam: match.winner_team } : {}),
      });
      return isCompleted ? "Details saved." : "Details saved. Players were emailed.";
    });

  const savePlayers = (thenNext: boolean) =>
    runStep("players", thenNext, async () => {
      if (!isFull(slots)) throw new Error("Pick all four players.");
      await adminFetch(`/api/admin/matches/${matchId}/teams`, "PATCH", {
        team1: { player1Id: Number(slots[0]), player2Id: Number(slots[1]) },
        team2: { player1Id: Number(slots[2]), player2Id: Number(slots[3]) },
      });
      return "Players updated.";
    });

  const setStatus = (status: "cancelled" | "scheduled") =>
    run(status, async () => {
      await adminFetch(`/api/admin/matches/${matchId}/update`, "PATCH", { status });
      if (hasResult) invalidatePlayerCards();
      const undone = hasResult ? "Result removed (ratings undone). " : "";
      return status === "cancelled" ? `${undone}Match cancelled. Players were emailed.` : `${undone}Match is scheduled again.`;
    });

  const rejectReport = () =>
    run("reject", async () => {
      await adminFetch(`/api/admin/matches/${matchId}/report`, "POST", { action: "reject" });
      return "Posted score rejected. The posting team was emailed.";
    });

  const forfeit = () =>
    run("forfeit", async () => {
      await adminFetch(`/api/admin/matches/${matchId}/update`, "PATCH", {
        status: "forfeit",
        forfeitWinnerTeam: Number(forfeitWinner),
      });
      return "Recorded as a forfeit (6–0 6–0, no rating change).";
    });

  const remove = () =>
    run("delete", async () => {
      await adminFetch(`/api/admin/matches/${matchId}/delete`, "DELETE");
      return `Match #${matchId} deleted.`;
    });

  const resultBlocker = scoreBlocker(score);

  // ── Categories ──
  const sets = (match.sets ?? []).slice().sort((a, b) => a.set_number - b.set_number);
  const scoreText = sets.map((x) => `${x.team_1_games}–${x.team_2_games}`).join(" ");
  const steps: Step<StepKey>[] = [
    {
      key: "result",
      label: "Result",
      hidden: match.status === "cancelled",
      status: isScheduled ? (isPast || report ? "todo" : "optional") : "done",
      note: isScheduled
        ? report
          ? report.status === "disputed" ? "score disputed" : "score posted, confirm it"
          : isPast ? "needs the score" : "not played yet"
        : match.status === "forfeit" ? "forfeit" : scoreText,
    },
    {
      key: "details",
      label: "When & where",
      status: original.date && original.venue.trim() ? "done" : "todo",
      note: [formatMatchDate(match.date_local, match.time_local), match.venue].filter(Boolean).join(" · ") || "date and venue",
      dirty: detailsChanged,
    },
    {
      key: "players",
      label: "Players",
      // Once there's a result the lineup is fixed.
      hidden: !(isScheduled || match.status === "cancelled"),
      status: isFull(originalSlots) ? "done" : "todo",
      note: isFull(originalSlots) ? "4 players" : "missing players",
      dirty: slotsChanged,
    },
    {
      key: "outcome",
      label: match.status === "cancelled" ? "Cancelled" : hasResult ? "Undo result" : "Didn't go ahead?",
      status: "info",
      note:
        match.status === "cancelled"
          ? "reschedule or delete"
          : hasResult ? "reopen, cancel, delete" : "forfeit, cancel, delete",
    },
  ];
  const [active, setActive] = useStep(steps);
  const next = nextStep(steps, active);
  function go(k: StepKey) {
    setActive(k);
    setMsg(null);
  }

  return (
    <div className="space-y-5">
      {error && <Notice tone="error">{error}</Notice>}
      {createdBy !== null && (
        <p className="text-xs text-slate-400">
          Added by <span className="text-slate-200">{nameOf(createdBy)}</span> from the site.
        </p>
      )}
      <StepNav steps={steps} active={active} onSelect={go} />

      {active === "result" && (
        <StepPanel
          title={isScheduled ? "Enter result" : "Result"}
          intro={isScheduled && !isPast ? "This match is in the future. Enter the score once it's played." : undefined}
        >
          {isScheduled && report && (
            <Notice tone={report.status === "disputed" ? "warning" : "info"}>
              {nameOf(report.reportedByPlayerId)} posted{" "}
              <span className="font-mono">{report.sets.map((x) => `${x.team1Games}–${x.team2Games}`).join(" ")}</span>
              {report.status === "disputed"
                ? `, and the other team disputed it${report.note ? `: “${report.note}”` : "."}`
                : ". The other team hasn't confirmed it yet."}{" "}
              Saving the result below confirms it (edit the score first if it&apos;s wrong).
            </Notice>
          )}
          {isScheduled && (
            <>
              <ScoreGrid drafts={drafts} onChange={setDrafts} teamNames={teamNames} lineup={lineup} ratingOf={preRatingOf} byId={byId} autoFocus={isPast} />
              <div className="flex items-center justify-end gap-3">
                {resultBlocker && <span className="text-xs text-slate-500">{resultBlocker}</span>}
                {report && (
                  <ConfirmButton label="Reject posted score" confirmLabel="Yes, reject it" busy={busy === "reject"} onConfirm={() => void rejectReport()} />
                )}
                <Button variant="primary" busy={busy === "result"} disabled={!!resultBlocker || !!busy} onClick={() => void saveResult()}>
                  {report ? "Confirm & save result" : "Save result"}
                </Button>
              </div>
            </>
          )}

          {(isCompleted || match.status === "forfeit") && !editingScore && <ScoreSummary match={match} names={teamNames} />}

          {isCompleted &&
            (!editingScore ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  {revise === null
                    ? "Checking whether the score can be edited…"
                    : revise.eligible
                      ? "This is the latest match for all four players, so the score can still be corrected."
                      : revise.reason}
                </span>
                <Button disabled={!revise?.eligible} onClick={() => setEditingScore(true)}>
                  Edit score
                </Button>
              </div>
            ) : (
              <>
                <h4 className="text-sm font-semibold text-white">Correct the score</h4>
                <ScoreGrid drafts={drafts} onChange={setDrafts} teamNames={teamNames} lineup={lineup} ratingOf={preRatingOf} byId={byId} autoFocus />
                <div className="flex items-center justify-end gap-2">
                  <Button variant="ghost" onClick={() => { setEditingScore(false); setDrafts(draftsOf(match)); }}>
                    Cancel
                  </Button>
                  <Button variant="primary" busy={busy === "revise"} disabled={!!resultBlocker || !!busy} onClick={() => void saveRevision()}>
                    Save corrected score
                  </Button>
                </div>
              </>
            ))}
        </StepPanel>
      )}

      {active === "details" && (
        <StepPanel
          title="When & where"
          intro={isScheduled ? "Players are emailed when the details change." : undefined}
          actions={
            <StepActions
              dirty={detailsChanged}
              busy={busy === "details"}
              blocker={!details.date ? "Pick a date." : !details.venue.trim() ? "Pick a venue." : null}
              message={msg}
              next={next}
              onSave={(n) => void saveDetails(n)}
              onDiscard={() => setDetails(original)}
              onNext={() => next && go(next.key)}
              saveLabel="Save details"
            />
          }
        >
          <MatchDetailsFields value={details} onChange={setDetails} venueNames={venueNames} eventOptions={eventOptions} />
          {!detailsChanged && match.event_id && (
            <p className="text-[11px] text-slate-500">Event: {eventOptions.find((e) => e.id === String(match.event_id))?.label ?? match.event_id}</p>
          )}
        </StepPanel>
      )}

      {active === "players" && (
        <StepPanel
          title="Players"
          intro="Who plays. Fixed once a result is entered."
          actions={
            <StepActions
              dirty={slotsChanged}
              busy={busy === "players"}
              blocker={isFull(slots) ? null : "Pick all four players."}
              message={msg}
              next={next}
              onSave={(n) => void savePlayers(n)}
              onDiscard={() => setSlots(originalSlots)}
              onNext={() => next && go(next.key)}
              saveLabel="Save players"
            />
          }
        >
          <LineupPicker slots={slots} onChange={setSlots} options={players} ratingOf={ratingOf} />
        </StepPanel>
      )}

      {active === "outcome" && isScheduled && (
        <StepPanel title="Didn't go ahead?">
          <div className="space-y-2">
            <p className="text-xs text-slate-400">Forfeit: the winners get 6–0 6–0 and nobody&apos;s rating changes.</p>
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                ariaLabel="Forfeit winner"
                value={forfeitWinner}
                options={[
                  { value: "1", label: `${teamNames[0]} win` },
                  { value: "2", label: `${teamNames[1]} win` },
                ]}
                onChange={setForfeitWinner}
              />
              <Button busy={busy === "forfeit"} disabled={!forfeitWinner || !!busy} onClick={() => void forfeit()}>
                Record forfeit
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-slate-800 pt-3">
            <ConfirmButton label="Cancel match" confirmLabel="Yes, cancel it" busy={busy === "cancelled"} onConfirm={() => void setStatus("cancelled")} />
            <ConfirmButton label="Delete match" confirmLabel="Delete for good" busy={busy === "delete"} onConfirm={() => void remove()} />
          </div>
        </StepPanel>
      )}

      {active === "outcome" && hasResult && (
        <StepPanel
          title="Undo result"
          intro="Removes the score and every rating change from this match (later matches are re-anchored), and voids its predictions. The players are emailed."
        >
          <div className="flex flex-wrap gap-2">
            <ConfirmButton label="Reopen as scheduled" confirmLabel="Yes, remove the result" busy={busy === "scheduled"} onConfirm={() => void setStatus("scheduled")} />
            <ConfirmButton label="Remove result & cancel" confirmLabel="Yes, cancel it" busy={busy === "cancelled"} onConfirm={() => void setStatus("cancelled")} />
          </div>
          {match.status === "forfeit" ? (
            <div className="border-t border-slate-800 pt-3">
              <ConfirmButton label="Delete match" confirmLabel="Delete for good" busy={busy === "delete"} onConfirm={() => void remove()} />
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">To delete a completed match, undo its result first.</p>
          )}
        </StepPanel>
      )}

      {active === "outcome" && match.status === "cancelled" && (
        <StepPanel title="Cancelled" intro="Put it back on the schedule, or delete it.">
          <div className="flex flex-wrap gap-2">
            <Button busy={busy === "scheduled"} onClick={() => void setStatus("scheduled")}>
              Schedule again
            </Button>
            <ConfirmButton label="Delete match" confirmLabel="Delete for good" busy={busy === "delete"} onConfirm={() => void remove()} />
          </div>
        </StepPanel>
      )}

      <Link
        href={`/matches?view=feed${match.date_local ? `&day=${match.date_local}` : ""}`}
        target="_blank"
        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#00C8DC]"
      >
        Match #{matchId} on the public site <ExternalLink className="h-3 w-3" />
      </Link>
    </div>
  );
}

function ScoreSummary({ match, names }: { match: MatchWithTeams; names: [string, string] }) {
  const sets = (match.sets ?? []).slice().sort((a, b) => a.set_number - b.set_number);
  return (
    <div className="rounded-xl border border-slate-800 p-3">
      {[1, 2].map((n) => (
        <div key={n} className="flex items-center justify-between gap-3 py-1">
          <span className={`truncate text-sm ${match.winner_team === n ? "font-semibold text-[#00C8DC]" : "text-slate-300"}`}>
            {match.winner_team === n && "✓ "}
            {names[n - 1]}
          </span>
          <span className="flex gap-3 font-mono text-base">
            {sets.map((s) => {
              const mine = n === 1 ? s.team_1_games : s.team_2_games;
              const theirs = n === 1 ? s.team_2_games : s.team_1_games;
              return (
                <span key={s.set_number} className={mine > theirs ? "text-white" : "text-slate-500"}>
                  {mine}
                </span>
              );
            })}
          </span>
        </div>
      ))}
      {match.status === "forfeit" && <p className="mt-1 text-[11px] text-slate-500">Forfeit: no rating change.</p>}
    </div>
  );
}
