"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { displayStatus } from "@/app/events/eventDisplay";
import { Button, Field, MoreOptions, Notice, Segmented, Sheet, inputCls } from "@/components/admin/ui";
import { usePlayerOptions, useVenueNames } from "@/components/admin/useAdminLookups";
import { PlayerPicker } from "@/components/admin/matches/PlayerPicker";
import { ScoreGrid } from "@/components/admin/matches/ScoreGrid";
import {
  EMPTY_SETS,
  MATCH_TYPES,
  parseScore,
  scoreBlocker,
  todayLocal,
  type SetDraft,
} from "@/components/admin/matches/matchForm";
import { errorMessage, memberFetch, memberMatchesChanged } from "./memberMatches";

type RunningEvent = { id: string; label: string };

/** Events running today (by dates): the only ones a member can add a match to. */
function useRunningEvents(): RunningEvent[] {
  const [events, setEvents] = useState<RunningEvent[]>([]);
  useEffect(() => {
    let active = true;
    void supabase
      .from("events")
      .select("event_id,name,status,start_date,end_date")
      .then(({ data }) => {
        if (!active) return;
        const today = todayLocal();
        setEvents(
          (data ?? [])
            .filter((e) => displayStatus(e, today) === "live")
            .map((e) => ({ id: String(e.event_id), label: e.name?.trim() || `Event ${e.event_id}` })),
        );
      });
    return () => {
      active = false;
    };
  }, []);
  return events;
}

const WHEN = [
  { value: "played", label: "Already played" },
  { value: "upcoming", label: "Upcoming" },
] as const;

/**
 * A member adds a match they play in: partner, two opponents, date and venue. "Already played"
 * adds the score, which counts once an opponent confirms it. An event is optional (running ones
 * only); without one the match is a duel.
 */
export function AddMatchSheet({ myPlayerId, onClose }: { myPlayerId: string; onClose: () => void }) {
  const { options: players, byId, ratingOf } = usePlayerOptions();
  const venueNames = useVenueNames();
  const events = useRunningEvents();
  const venueListId = useId();

  const [when, setWhen] = useState<"played" | "upcoming">("played");
  const [partner, setPartner] = useState<string | null>(null);
  const [opp1, setOpp1] = useState<string | null>(null);
  const [opp2, setOpp2] = useState<string | null>(null);
  const [date, setDate] = useState(todayLocal());
  const [time, setTime] = useState("");
  const [venue, setVenue] = useState("");
  const [eventId, setEventId] = useState("");
  const [type, setType] = useState<string>("group");
  const [drafts, setDrafts] = useState<SetDraft[]>(EMPTY_SETS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const played = when === "played";
  const today = todayLocal();
  const score = useMemo(() => parseScore(drafts), [drafts]);
  const picked = [myPlayerId, partner, opp1, opp2];
  const lineup =
    partner && opp1 && opp2
      ? ([
          [myPlayerId, partner],
          [opp1, opp2],
        ] as [[string, string], [string, string]])
      : null;

  const name = (id: string | null) => (id ? byId.get(id)?.nickname || byId.get(id)?.name || "?" : "?");
  const teamNames: [string, string] = [`${name(myPlayerId)} & ${name(partner)}`, `${name(opp1)} & ${name(opp2)}`];

  const blocker = !lineup
    ? "Pick your partner and both opponents."
    : !date
      ? "Pick a date."
      : played && date > today
        ? "A played match can't be in the future."
        : !venue.trim()
          ? "Pick a venue."
          : played
            ? scoreBlocker(score)
            : null;

  const exclude = (self: string | null) => picked.filter((p): p is string => p !== null && p !== self);

  const submit = async () => {
    if (blocker || !lineup) return;
    setBusy(true);
    setError(null);
    try {
      const res = await memberFetch<{ matchId: number; message: string }>("/api/matches", "POST", {
        team1: { player1Id: Number(lineup[0][0]), player2Id: Number(lineup[0][1]) },
        team2: { player1Id: Number(lineup[1][0]), player2Id: Number(lineup[1][1]) },
        dateLocal: date,
        timeLocal: time || null,
        venue: venue.trim(),
        eventId: eventId ? Number(eventId) : null,
        type: eventId ? type : "duel",
        sets: played ? score.sets : undefined,
      });
      memberMatchesChanged();
      setDone(res.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Sheet
        open
        onClose={onClose}
        title="Match added"
        footer={
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        }
      >
        <Notice tone="success">{done}</Notice>
        <p className="text-sm text-slate-400">
          {played
            ? "It shows as unconfirmed until one of your opponents confirms the score. You'll find it under To do on your dashboard."
            : "Post the score from your dashboard once you've played."}
        </p>
      </Sheet>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Add a match"
      subtitle="Who played, where and when. Your opponents confirm the score."
      footer={
        <>
          {blocker && <span className="mr-auto text-xs text-slate-500">{blocker}</span>}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} disabled={!!blocker} onClick={() => void submit()}>
            {played ? "Post score" : "Schedule match"}
          </Button>
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}

      <Segmented ariaLabel="When" value={when} options={WHEN} onChange={setWhen} />

      <div className="flex flex-col gap-3 sm:grid sm:grid-cols-2">
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-xs font-medium text-slate-300">Your team</legend>
          <div className="rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2 text-sm text-slate-200">
            {name(myPlayerId)} <span className="text-xs text-slate-500">(you)</span>
          </div>
          <PlayerPicker label="Partner" value={partner} options={players} exclude={exclude(partner)} onChange={setPartner} />
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-xs font-medium text-slate-300">Opponents</legend>
          <PlayerPicker label="Opponent 1" value={opp1} options={players} exclude={exclude(opp1)} onChange={setOpp1} />
          <PlayerPicker label="Opponent 2" value={opp2} options={players} exclude={exclude(opp2)} onChange={setOpp2} />
        </fieldset>
      </div>

      <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2">
        <Field label="Date">
          <input
            type="date"
            value={date}
            max={played ? today : undefined}
            onChange={(e) => setDate(e.target.value)}
            className={inputCls}
          />
        </Field>
        <Field label="Venue">
          <input
            list={venueListId}
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            placeholder="Pick or type a venue"
            className={inputCls}
          />
          <datalist id={venueListId}>
            {venueNames.map((v) => (
              <option key={v} value={v} />
            ))}
          </datalist>
        </Field>
      </div>

      <MoreOptions
        summary={[time && `at ${time}`, eventId && events.find((e) => e.id === eventId)?.label].filter(Boolean).join(" · ") || "time, event"}
      >
        <Field label="Start time" optional>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={inputCls} />
        </Field>
        <Field label="Event" optional hint={events.length === 0 ? "No event is running right now." : undefined}>
          <select value={eventId} onChange={(e) => setEventId(e.target.value)} className={inputCls} disabled={events.length === 0}>
            <option value="">No event (a duel)</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        </Field>
        {eventId && (
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Type</span>
            <Segmented ariaLabel="Match type" value={type} options={MATCH_TYPES} onChange={setType} />
          </div>
        )}
      </MoreOptions>

      {played && (
        <div className="space-y-2 rounded-xl border border-slate-800 p-3">
          <ScoreGrid drafts={drafts} onChange={setDrafts} teamNames={teamNames} lineup={lineup} ratingOf={ratingOf} byId={byId} />
          <p className="text-[11px] text-slate-500">Your opponents confirm the score before it counts toward ratings.</p>
        </div>
      )}
    </Sheet>
  );
}
