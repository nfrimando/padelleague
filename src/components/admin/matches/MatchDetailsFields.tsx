"use client";

import { useId } from "react";
import { Field, MoreOptions, Segmented, inputCls } from "../ui";
import { MATCH_TYPES } from "./matchForm";

export type MatchDetails = {
  date: string;
  time: string;
  venue: string;
  eventId: string;
  type: string;
  youtube: string;
};

/**
 * Date, venue, event and type up front; time and video folded away. The venue is free text with
 * court-map names suggested: a DB trigger links the label to the venue.
 */
export function MatchDetailsFields({
  value,
  onChange,
  venueNames,
  eventOptions,
}: {
  value: MatchDetails;
  onChange: (value: MatchDetails) => void;
  venueNames: string[];
  eventOptions: Array<{ id: string; label: string; live: boolean }>;
}) {
  const venueListId = useId();
  const set = <K extends keyof MatchDetails>(key: K, v: MatchDetails[K]) => onChange({ ...value, [key]: v });

  const optional = [value.time && `at ${value.time.slice(0, 5)}`, value.youtube && "video"]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2">
        <Field label="Date">
          <input type="date" value={value.date} onChange={(e) => set("date", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Venue">
          <input
            list={venueListId}
            value={value.venue}
            onChange={(e) => set("venue", e.target.value)}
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

      <Field label="Event" optional>
        <select value={value.eventId} onChange={(e) => set("eventId", e.target.value)} className={inputCls}>
          <option value="">No event (casual)</option>
          {eventOptions.map((e) => (
            <option key={e.id} value={e.id}>
              {e.label}
              {e.live ? " · live" : ""}
            </option>
          ))}
        </select>
      </Field>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-300">Type</span>
        <Segmented ariaLabel="Match type" value={value.type} options={MATCH_TYPES} onChange={(t) => set("type", t)} />
      </div>

      <MoreOptions summary={optional || "time, video"}>
        <Field label="Start time" optional>
          <input type="time" value={value.time} onChange={(e) => set("time", e.target.value)} className={inputCls} />
        </Field>
        <Field label="YouTube link" optional>
          <input
            type="url"
            value={value.youtube}
            onChange={(e) => set("youtube", e.target.value)}
            placeholder="https://youtube.com/watch?v=…"
            className={inputCls}
          />
        </Field>
      </MoreOptions>
    </div>
  );
}

export function detailsPayload(d: MatchDetails) {
  return {
    dateLocal: d.date || null,
    timeLocal: d.time || null,
    venue: d.venue.trim() || null,
    eventId: d.eventId ? Number(d.eventId) : null,
    type: d.type,
    youtubeLink: d.youtube.trim() || null,
  };
}
