import type { Event } from "@/lib/types";

/** What the page shows, which can differ from the stored `events.status`. */
export type EventDisplayStatus = "upcoming" | "live" | "completed";

/**
 * Status from the dates, so a row whose `status` was never updated (e.g. still
 * "upcoming" after it ran) reads right. A stored "completed" always wins; with
 * no dates the stored status is used. `today` is a local `YYYY-MM-DD`.
 */
export function displayStatus(
  event: Pick<Event, "status" | "start_date" | "end_date">,
  today: string,
): EventDisplayStatus {
  if (event.status === "completed") return "completed";
  const start = event.start_date ?? null;
  const end = event.end_date ?? null;
  if (end && today > end) return "completed";
  if (start && today < start) return "upcoming";
  if (start) return "live";
  return event.status === "ongoing" ? "live" : "upcoming";
}

export const STATUS_LABEL: Record<EventDisplayStatus, string> = {
  upcoming: "Upcoming",
  live: "Live",
  completed: "Completed",
};

export const STATUS_CHIP: Record<EventDisplayStatus, string> = {
  upcoming: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  live: "border-[#00C8DC]/40 bg-[#00C8DC]/15 text-[#00C8DC]",
  completed: "border-[#687FA3]/25 bg-[#687FA3]/10 text-[#687FA3]",
};

const TYPE_LABELS: Record<string, string> = {
  league_season: "Season",
  king_of_the_court: "King of the Court",
  open_event: "Open",
};

export function eventTypeLabel(type: string | null | undefined): string {
  if (!type) return "Event";
  return (
    TYPE_LABELS[type] ??
    type
      .split("_")
      .filter(Boolean)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join(" ")
  );
}

export function eventName(event: Pick<Event, "name" | "event_id">): string {
  return event.name?.trim() || `Event #${event.event_id}`;
}

const parse = (d: string) => new Date(`${d}T00:00:00`);
const fmt = (d: string, opts: Intl.DateTimeFormatOptions) =>
  parse(d).toLocaleDateString("en-PH", opts);

/** "Oct 17 – Dec 11, 2026", "Mar 3 – 20, 2025", "Jul 19, 2026" or "Dates TBD". */
export function formatDateRange(start?: string | null, end?: string | null): string {
  if (!start && !end) return "Dates TBD";
  if (!start) return `Until ${fmt(end!, { month: "short", day: "numeric", year: "numeric" })}`;
  if (!end || start === end) return fmt(start, { month: "short", day: "numeric", year: "numeric" });
  const s = parse(start);
  const e = parse(end);
  if (s.getFullYear() !== e.getFullYear()) {
    return `${fmt(start, { month: "short", day: "numeric", year: "numeric" })} – ${fmt(end, { month: "short", day: "numeric", year: "numeric" })}`;
  }
  if (s.getMonth() === e.getMonth()) {
    return `${fmt(start, { month: "short", day: "numeric" })} – ${e.getDate()}, ${e.getFullYear()}`;
  }
  return `${fmt(start, { month: "short", day: "numeric" })} – ${fmt(end, { month: "short", day: "numeric" })}, ${e.getFullYear()}`;
}

export function formatDate(d: string | null | undefined): string | null {
  return d ? fmt(d, { month: "short", day: "numeric", year: "numeric" }) : null;
}

/** The suggested rating range as one label, or null. */
export function ratingRangeLabel(event: Pick<Event, "restrictions">): string | null {
  const min = event.restrictions?.min_rating ?? null;
  const max = event.restrictions?.max_rating ?? null;
  if (min != null && max != null) return `Rating ${min}–${max}`;
  if (min != null) return `Rating ${min}+`;
  if (max != null) return `Rating ≤ ${max}`;
  return null;
}

export function feeLabel(event: Pick<Event, "requires_payment" | "registration_fee">): string {
  if (!event.requires_payment || !event.registration_fee) return "Free";
  return `₱${Number(event.registration_fee).toLocaleString()}`;
}

/** Year an event belongs to in the list (from its start date). */
export function eventYear(event: Pick<Event, "start_date" | "end_date">): string {
  return (event.start_date ?? event.end_date ?? "").slice(0, 4) || "Undated";
}

/**
 * The event's hand-made standings page (a static HTML in `public/`, e.g. `/11.html`), set in
 * Admin › Events › Event page. A site path or an https URL; null when the event has none.
 */
export function standingsHref(event: Pick<Event, "url_link">): string | null {
  const href = event.url_link?.trim();
  return href && (href.startsWith("/") || href.startsWith("https://")) ? href : null;
}
