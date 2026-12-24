import type { Step, StepStatus } from "../steps";
import type { AdminVenue, CourtsAdminData } from "./api";

export type VenueStepKey = "basics" | "location" | "photos" | "courts" | "dates" | "club" | "admin";

/** Form fields edited in each category (photos and courts save on their own). */
export const VENUE_STEP_FIELDS: Record<VenueStepKey, string[]> = {
  basics: ["name", "status", "venue_type", "access"],
  location: ["location", "city", "province", "region"],
  photos: [],
  courts: [],
  dates: ["opened", "closed"],
  club: ["operator", "parent_venue_id", "site_label", "aliases"],
  admin: ["booking_url", "google_place_id", "source_1", "source_2", "last_checked", "notes"],
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * What each category of a venue looks like now (saved data, not unsaved edits).
 * "todo" marks what the public page still lacks: type/access, a location, a cover photo, courts.
 */
export function venueSteps(venue: AdminVenue, data: CourtsAdminData): Step<VenueStepKey>[] {
  const isSite = !!venue.parent_venue_id;
  const courts = data.courts.filter((c) => c.venue_id === venue.venue_id);
  const photos = data.photos.filter((p) => p.venue_id === venue.venue_id);
  const cover = photos.find((p) => p.is_cover);
  const pending = photos.filter((p) => p.status === "pending").length;
  const history = data.history.filter((h) => h.venue_id === venue.venue_id).length;
  const hasCoords = venue.latitude != null && venue.longitude != null;
  const courtGaps = courts.filter((c) => !c.surface_color || !c.cover).length;

  const basicsMissing = [!venue.venue_type && "type", (!venue.access || venue.access === "Unknown") && "access"].filter(Boolean) as string[];
  const locationMissing = [!hasCoords && "map pin", !venue.city && "city"].filter(Boolean) as string[];
  const optional = (filled: boolean): StepStatus => (filled ? "done" : "optional");

  return [
    {
      key: "basics",
      label: "Basics",
      status: basicsMissing.length ? "todo" : "done",
      note: basicsMissing.length ? `${basicsMissing.join(", ")} missing` : `${venue.status} · ${venue.access}`,
    },
    {
      key: "location",
      label: "Location",
      status: locationMissing.length ? "todo" : "done",
      note: locationMissing.length ? `${locationMissing.join(", ")} missing` : venue.city ?? undefined,
    },
    {
      key: "photos",
      label: "Photos",
      // Reviews and photos belong to the club, not its sites.
      hidden: isSite,
      status: cover ? "done" : "todo",
      note: cover ? `${plural(photos.length, "photo")}${pending ? ` · ${pending} waiting` : ""}` : photos.length ? "no cover yet" : "no photos",
    },
    {
      key: "courts",
      label: "Courts",
      status: courts.length > 0 && courtGaps === 0 ? "done" : "todo",
      note: courts.length === 0 ? "none recorded" : courtGaps ? `colour or cover missing on ${courtGaps}` : plural(courts.length, "court"),
    },
    {
      key: "dates",
      label: "Dates & history",
      status: optional(!!venue.opened_on),
      note: venue.opened_on ? `${plural(history, "event")}` : "opening date unknown",
    },
    {
      key: "club",
      label: "Club & sites",
      status: optional(!!(venue.operator || venue.parent_venue_id || venue.aliases?.length)),
      note: isSite ? "a site of another club" : venue.aliases?.length ? plural(venue.aliases.length, "alias") : "operator, aliases",
    },
    {
      key: "admin",
      label: "Sources & notes",
      status: optional(!!(venue.source_1 || venue.last_checked)),
      note: venue.last_checked ? `checked ${venue.last_checked}` : "sources, last checked",
    },
  ];
}

/** Categories still to fill, for the venue list. */
export function venueTodos(venue: AdminVenue, data: CourtsAdminData): VenueStepKey[] {
  return venueSteps(venue, data)
    .filter((s) => !s.hidden && s.status === "todo")
    .map((s) => s.key);
}
