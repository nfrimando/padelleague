export const SCHEDULE_MATCH_TYPE_OPTIONS = [
  "duel",
  "kotc",
  "group",
  "finals",
] as const;

// Labels admins pick for matches.venue. Each resolves to a court-map venue (name or alias)
// via the matches_set_venue_id trigger; a new label needs an alias (Admin › Courts › Match venues).
export const SCHEDULE_MATCH_VENUE_OPTIONS = [
  "ACC",
  "Manila Polo Club",
  "MPC Arcovia",
  "MPC BGC",
  "Padel 300",
  "Palm Beach",
  "Play Padel Greenfield",
  "Play Padel McKinley",
  "Play Padel Pavilion",
  "Prosmash Makati",
  "Unilab",
  "Warehouse 71",
] as const;

export const MATCH_STATUS_OPTIONS = [
  "completed",
  "scheduled",
  "forfeit",
  "cancelled",
  "assigned",
] as const;

export const UPDATE_MATCH_STATUS_OPTIONS = [
  "scheduled",
  "forfeit",
  "cancelled",
] as const;

export type MatchStatusValue = (typeof MATCH_STATUS_OPTIONS)[number];
