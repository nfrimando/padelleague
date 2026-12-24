// Peer assessments: pure rules for turning raters' ratings into a result.
// Used by the admin resolve route and the Admin › Requests sheet (prefill + gate).

export type AssessmentKind = "applicant" | "recalibration";
export type AssessmentStatus = "pending" | "resolved" | "cancelled";
export type AssessmentOutcome = "approved" | "retained" | "updated";

/** An applicant needs this many submitted ratings before approval (unless overridden). */
export const MIN_APPLICANT_RATINGS = 3;
/** A recalibration needs at least one submitted rating to change the rating. */
export const MIN_RECALIBRATION_RATINGS = 1;

export function minRatings(kind: AssessmentKind): number {
  return kind === "applicant" ? MIN_APPLICANT_RATINGS : MIN_RECALIBRATION_RATINGS;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Submitted (non-null, finite, non-negative) ratings. */
export function submittedRatings(ratings: Array<number | string | null | undefined>): number[] {
  return ratings
    .map((r) => (r == null || r === "" ? null : Number(r)))
    .filter((r): r is number => r != null && Number.isFinite(r) && r >= 0);
}

/** Average of submitted ratings, rounded to 2 decimals; null when there are none. */
export function averageRating(ratings: Array<number | string | null | undefined>): number | null {
  const list = submittedRatings(ratings);
  if (list.length === 0) return null;
  return round2(list.reduce((sum, r) => sum + r, 0) / list.length);
}

/** Parse an admin-entered rating; null when blank or invalid. */
export function parseRating(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || n < 0 || n > 10) return null;
  return round2(n);
}

export type ResolvePlan =
  | { ok: true; outcome: AssessmentOutcome; rating: number | null; average: number | null; count: number }
  | { ok: false; error: string };

/**
 * Decide what resolving an assessment does.
 * - applicant: always "approved" at the override, else the average (needs MIN_APPLICANT_RATINGS).
 * - recalibration "retained": keeps the rating; "updated": the override, else the average.
 */
export function planResolution(input: {
  kind: AssessmentKind;
  ratings: Array<number | string | null | undefined>;
  decision?: "retained" | "updated";
  override?: number | null;
}): ResolvePlan {
  const count = submittedRatings(input.ratings).length;
  const average = averageRating(input.ratings);
  const override = input.override ?? null;

  if (input.kind === "applicant") {
    if (override !== null) return { ok: true, outcome: "approved", rating: override, average, count };
    if (count < MIN_APPLICANT_RATINGS || average === null) {
      return {
        ok: false,
        error: `At least ${MIN_APPLICANT_RATINGS} ratings are needed (${count} so far), or set a rating yourself.`,
      };
    }
    return { ok: true, outcome: "approved", rating: average, average, count };
  }

  if (input.decision === "retained") return { ok: true, outcome: "retained", rating: null, average, count };
  if (input.decision !== "updated") return { ok: false, error: "Choose keep or update." };
  if (override !== null) return { ok: true, outcome: "updated", rating: override, average, count };
  if (average === null) {
    return { ok: false, error: "No ratings submitted yet. Set a rating yourself or keep the current one." };
  }
  return { ok: true, outcome: "updated", rating: average, average, count };
}
