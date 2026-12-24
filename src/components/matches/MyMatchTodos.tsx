"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { usePlayerDirectory } from "@/lib/usePlayerDirectory";
import { Button, Notice, Sheet, inputCls } from "@/components/admin/ui";
import { usePlayerOptions } from "@/components/admin/useAdminLookups";
import { ScoreGrid } from "@/components/admin/matches/ScoreGrid";
import { EMPTY_SETS, parseScore, scoreBlocker, todayLocal, type SetDraft } from "@/components/admin/matches/matchForm";
import { formatMatchDate } from "@/components/admin/matches/matchDisplay";
import {
  errorMessage,
  memberFetch,
  memberMatchesChanged,
  useMemberMatchesVersion,
  type MyOpenMatch,
} from "./memberMatches";

/** What the member has to do about one of their scheduled matches, or null for nothing yet. */
export type MatchTodoKind = "confirm" | "post" | "disputed" | "waiting";

export function matchTodoKind(m: MyOpenMatch, today: string): MatchTodoKind | null {
  if (m.report?.status === "disputed") return "disputed";
  if (m.report?.status === "pending") return m.report.reportedTeam === m.myTeam ? "waiting" : "confirm";
  if (m.dateLocal && m.dateLocal <= today) return "post";
  return null;
}

/** The caller's scheduled matches (GET /api/matches), reloaded after any member match write. */
export function useMyOpenMatches(enabled: boolean): { matches: MyOpenMatch[]; loading: boolean } {
  const version = useMemberMatchesVersion();
  const [matches, setMatches] = useState<MyOpenMatch[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    memberFetch<{ matches: MyOpenMatch[] }>("/api/matches")
      .then((r) => active && setMatches(r.matches ?? []))
      .catch(() => active && setMatches([]))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [enabled, version]);
  return { matches, loading };
}

const COPY: Record<MatchTodoKind, { label: string; tone: string }> = {
  confirm: { label: "Confirm the score", tone: "text-[#00C8DC]" },
  post: { label: "Post the score", tone: "text-[#00C8DC]" },
  disputed: { label: "Score disputed", tone: "text-amber-300" },
  waiting: { label: "Waiting for opponents", tone: "text-[#687FA3]" },
};

const pillCls =
  "shrink-0 inline-flex items-center rounded-full px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition-colors disabled:cursor-not-allowed disabled:opacity-50";
const primaryPill = `${pillCls} bg-[#00C8DC] text-[#0E1523] hover:bg-white`;
const ghostPill = `${pillCls} border border-[#687FA3]/30 text-[#687FA3] hover:text-white hover:border-[#687FA3]/60`;

/** Posts (or re-posts) a score for an existing match. */
function PostScoreSheet({
  match,
  teamNames,
  onClose,
}: {
  match: MyOpenMatch;
  teamNames: [string, string];
  onClose: () => void;
}) {
  const { byId, ratingOf } = usePlayerOptions();
  const [drafts, setDrafts] = useState<SetDraft[]>(EMPTY_SETS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const score = useMemo(() => parseScore(drafts), [drafts]);
  const blocker = scoreBlocker(score);
  const lineup =
    match.team1.every(Boolean) && match.team2.every(Boolean)
      ? ([match.team1.map(String), match.team2.map(String)] as [[string, string], [string, string]])
      : null;

  const submit = async () => {
    if (blocker) return;
    setBusy(true);
    setError(null);
    try {
      await memberFetch(`/api/matches/${match.matchId}/report`, "POST", { sets: score.sets });
      memberMatchesChanged();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="Post the score"
      subtitle={`${teamNames[0]} vs ${teamNames[1]} · ${formatMatchDate(match.dateLocal)}`}
      footer={
        <>
          {blocker && <span className="mr-auto text-xs text-slate-500">{blocker}</span>}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} disabled={!!blocker} onClick={() => void submit()}>
            Post score
          </Button>
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      <ScoreGrid drafts={drafts} onChange={setDrafts} teamNames={teamNames} lineup={lineup} ratingOf={ratingOf} byId={byId} autoFocus />
      <p className="text-[11px] text-slate-500">The other team confirms the score before it counts toward ratings.</p>
    </Sheet>
  );
}

function MatchTodoRow({ match, kind, name }: { match: MyOpenMatch; kind: MatchTodoKind | null; name: (id: number | null) => string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [disputing, setDisputing] = useState(false);
  const [note, setNote] = useState("");
  const closePost = useCallback(() => setPosting(false), []);

  const teamNames: [string, string] = [
    `${name(match.team1[0])} & ${name(match.team1[1])}`,
    `${name(match.team2[0])} & ${name(match.team2[1])}`,
  ];
  const score = match.report?.sets.map((s) => `${s.team1Games}–${s.team2Games}`).join("  ");

  const act = async (action: "confirm" | "dispute" | "cancel", body?: unknown) => {
    setBusy(action);
    setError(null);
    try {
      await memberFetch(`/api/matches/${match.matchId}/${action}`, "POST", body ?? {});
      memberMatchesChanged({ rated: action === "confirm" });
    } catch (err) {
      setError(errorMessage(err));
      setBusy(null);
    }
  };

  const meta = [formatMatchDate(match.dateLocal), match.venue].filter(Boolean).join(" · ");

  return (
    <li className="rounded-xl border border-[#687FA3]/15 bg-[#0E1523]/60 p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-[10px] font-black uppercase tracking-widest ${kind ? COPY[kind].tone : "text-[#687FA3]"}`}>
            {kind ? COPY[kind].label : "Upcoming"}
          </p>
          <p className="mt-0.5 truncate text-sm font-bold text-white">
            {teamNames[0]} <span className="font-normal text-[#687FA3]">vs</span> {teamNames[1]}
          </p>
          <p className="truncate text-xs text-[#687FA3]">{meta}</p>
        </div>
        {score && (
          <span className={`shrink-0 font-mono text-sm font-bold ${kind === "disputed" ? "text-[#687FA3] line-through" : "text-white"}`}>
            {score}
          </span>
        )}
      </div>

      {kind === "disputed" && match.report?.note && (
        <p className="text-xs text-amber-200/80">“{match.report.note}”</p>
      )}
      {error && <p className="text-xs text-rose-300">{error}</p>}

      {disputing ? (
        <div className="space-y-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="What was the score? (optional)"
            className={inputCls}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={ghostPill} onClick={() => setDisputing(false)}>
              Back
            </button>
            <button
              type="button"
              className={primaryPill}
              disabled={!!busy}
              onClick={() => void act("dispute", { note })}
            >
              {busy === "dispute" ? "Sending…" : "Dispute score"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap justify-end gap-2">
          {match.createdByMe && (
            <button
              type="button"
              className={`${ghostPill} mr-auto`}
              disabled={!!busy}
              onClick={() => {
                if (window.confirm("Cancel this match? The players are emailed.")) void act("cancel");
              }}
            >
              {busy === "cancel" ? "Cancelling…" : "Cancel match"}
            </button>
          )}
          {kind === "confirm" && (
            <>
              <button type="button" className={ghostPill} disabled={!!busy} onClick={() => setDisputing(true)}>
                Dispute
              </button>
              <button type="button" className={primaryPill} disabled={!!busy} onClick={() => void act("confirm")}>
                {busy === "confirm" ? "Confirming…" : "Confirm"}
              </button>
            </>
          )}
          {(kind === "post" || kind === "disputed") && (
            <button type="button" className={primaryPill} onClick={() => setPosting(true)}>
              Post score
            </button>
          )}
          {kind === "waiting" && (
            <button type="button" className={ghostPill} onClick={() => setPosting(true)}>
              Change score
            </button>
          )}
        </div>
      )}

      {posting && createPortal(<PostScoreSheet match={match} teamNames={teamNames} onClose={closePost} />, document.body)}
    </li>
  );
}

/**
 * The member's matches that need something: a score to post or confirm, a dispute, or a posted
 * score waiting on the opponents. Upcoming matches they added are listed last (to cancel).
 */
export default function MyMatchTodos({ matches }: { matches: MyOpenMatch[] }) {
  const { directory } = usePlayerDirectory();
  const today = todayLocal();
  const name = (id: number | null) => (id === null ? "?" : directory.get(String(id))?.nickname || directory.get(String(id))?.name || "?");

  const ORDER: Record<string, number> = { confirm: 0, disputed: 1, post: 2, waiting: 3, upcoming: 4 };
  const rows = matches
    .map((m) => ({ m, kind: matchTodoKind(m, today) }))
    .filter(({ m, kind }) => kind !== null || m.createdByMe)
    .sort((a, b) => ORDER[a.kind ?? "upcoming"] - ORDER[b.kind ?? "upcoming"]);
  if (rows.length === 0) return null;

  return (
    <div className="bg-[#162032] border-y sm:border border-[#687FA3]/10 sm:rounded-3xl px-4 sm:px-5 py-4">
      <p className="mb-3 text-[10px] font-black uppercase tracking-[0.3em] text-[#687FA3]">My matches</p>
      <ul className="space-y-2">
        {rows.map(({ m, kind }) => (
          <MatchTodoRow key={m.matchId} match={m} kind={kind} name={name} />
        ))}
      </ul>
    </div>
  );
}

/** How many of these show in the To do list. */
export function myMatchTodoCount(matches: MyOpenMatch[]): number {
  const today = todayLocal();
  return matches.filter((m) => matchTodoKind(m, today) !== null || m.createdByMe).length;
}
