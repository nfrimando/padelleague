"use client";

import { useMemo, useState } from "react";
import { invalidateMatchCaches } from "@/lib/useMatchIndex";
import { invalidatePlayerCards } from "@/lib/usePlayerCards";
import { Button, Notice, Sheet, adminFetch, errorMessage } from "../ui";
import { useEventOptions, usePlayerOptions, useVenueNames } from "../useAdminLookups";
import { EMPTY_SLOTS, LineupPicker, isFull, type Slots } from "./LineupPicker";
import { MatchDetailsFields, detailsPayload, type MatchDetails } from "./MatchDetailsFields";
import { ScoreGrid } from "./ScoreGrid";
import {
  EMPTY_SETS,
  newMatchDefaults,
  parseScore,
  readLastUsed,
  rememberLastUsed,
  scoreBlocker,
  todayLocal,
  type SetDraft,
} from "./matchForm";

/**
 * New match: four players, date and venue are all that's asked. Event, type and venue default to
 * what was used last (or the live event). "Already played?" adds the score and saves it completed.
 */
export function NewMatchSheet({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (matchId: number, message: string) => void;
}) {
  const { options: eventOptions, liveIds } = useEventOptions();
  const { options: players, byId, ratingOf } = usePlayerOptions();
  const venueNames = useVenueNames();

  const [slots, setSlots] = useState<Slots>(EMPTY_SLOTS);
  const [details, setDetails] = useState<MatchDetails>(() => {
    const d = newMatchDefaults(readLastUsed(), [], new Set());
    return { date: todayLocal(), time: "", venue: d.venue, eventId: "", type: d.type, youtube: "" };
  });
  const [eventTouched, setEventTouched] = useState(false);
  const [played, setPlayed] = useState(false);
  const [drafts, setDrafts] = useState<SetDraft[]>(EMPTY_SETS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The event default needs the event list; until the admin picks one, keep following it.
  const effectiveDetails = useMemo(() => {
    if (eventTouched) return details;
    const known = new Set(eventOptions.map((e) => e.id));
    return { ...details, eventId: newMatchDefaults(readLastUsed(), liveIds, known).eventId };
  }, [details, eventTouched, eventOptions, liveIds]);

  const score = useMemo(() => parseScore(drafts), [drafts]);
  const lineup = isFull(slots)
    ? ([
        [slots[0], slots[1]],
        [slots[2], slots[3]],
      ] as [[string, string], [string, string]])
    : null;

  const name = (id: string | null) => (id ? byId.get(id)?.nickname || byId.get(id)?.name || "?" : "?");
  const teamNames: [string, string] = [`${name(slots[0])} & ${name(slots[1])}`, `${name(slots[2])} & ${name(slots[3])}`];

  const blocker = !lineup
    ? "Pick all four players."
    : !effectiveDetails.date
      ? "Pick a date."
      : !effectiveDetails.venue.trim()
        ? "Pick a venue."
        : played
          ? scoreBlocker(score)
          : null;

  const submit = async () => {
    if (blocker || !lineup) return;
    setBusy(true);
    setError(null);
    try {
      const res = await adminFetch<{ matchId: number; error?: string }>("/api/admin/matches/create", "POST", {
        ...detailsPayload(effectiveDetails),
        team1: { player1Id: Number(lineup[0][0]), player2Id: Number(lineup[0][1]) },
        team2: { player1Id: Number(lineup[1][0]), player2Id: Number(lineup[1][1]) },
        sets: played ? score.sets : undefined,
      });
      rememberLastUsed({
        eventId: effectiveDetails.eventId,
        type: effectiveDetails.type,
        venue: effectiveDetails.venue.trim(),
      });
      invalidateMatchCaches();
      if (played) invalidatePlayerCards();
      onCreated(res.matchId, played ? "Result saved. Players were emailed." : "Match scheduled. Players were emailed.");
    } catch (err) {
      // A result failure still leaves the match created as scheduled; the list will show it.
      invalidateMatchCaches();
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="New match"
      subtitle="Players, date and venue. Everything else is filled in."
      footer={
        <>
          {blocker && <span className="mr-auto text-xs text-slate-500">{blocker}</span>}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} disabled={!!blocker} onClick={() => void submit()}>
            {played ? "Save result" : "Schedule match"}
          </Button>
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}

      <LineupPicker slots={slots} onChange={setSlots} options={players} ratingOf={ratingOf} />

      <MatchDetailsFields
        value={effectiveDetails}
        onChange={(next) => {
          if (next.eventId !== effectiveDetails.eventId) setEventTouched(true);
          setDetails(next);
        }}
        venueNames={venueNames}
        eventOptions={eventOptions}
      />

      <div className="rounded-xl border border-slate-800">
        <label className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-sm text-slate-300">
          <span>
            Already played?
            <span className="ml-2 text-xs text-slate-500">Add the score and save it as completed</span>
          </span>
          <input
            type="checkbox"
            checked={played}
            onChange={(e) => setPlayed(e.target.checked)}
            className="h-4 w-4 cursor-pointer accent-[#00C8DC]"
          />
        </label>
        {played && (
          <div className="border-t border-slate-800 p-3">
            <ScoreGrid
              drafts={drafts}
              onChange={setDrafts}
              teamNames={teamNames}
              lineup={lineup}
              ratingOf={ratingOf}
              byId={byId}
            />
          </div>
        )}
      </div>
    </Sheet>
  );
}
