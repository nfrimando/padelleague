// Community content on venue pages: reviews and photos. Shared by the API routes (authoritative)
// and the forms (instant feedback).
import { cleanText } from "./inputs";

export const REVIEW_LIMITS = { body: 1000, name: 40, writesPerHour: 10 };
export const PHOTO_LIMITS = { caption: 200, credit: 40, perDay: 12, pendingPerUser: 20 };

/** A visible review as the public may read it (no user ids). */
export type VenueReview = {
  id: number;
  venue_id: string;
  player_id: number | null;
  author_name: string;
  rating: number;
  body: string | null;
  created_at: string;
  updated_at: string;
};

/** An approved photo. */
export type VenuePhoto = {
  id: number;
  venue_id: string;
  storage_path: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  credit_name: string | null;
  is_cover: boolean;
  created_at: string;
  /** Focal point (object-position %); absent before migration 20261225000004. */
  focus_x?: number;
  focus_y?: number;
};

export type ReviewSummary = { count: number; average: number };

export type ReviewInput = { rating: number; body: string | null; author_name: string | null };

export function validateReview(body: Record<string, unknown>): { ok: true; value: ReviewInput } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) errors.rating = "Pick 1 to 5 stars.";
  const text = typeof body.body === "string" ? body.body.trim() : "";
  if (text.length > REVIEW_LIMITS.body) errors.body = `Please keep it under ${REVIEW_LIMITS.body} characters.`;
  const name = cleanText(body.author_name, 200);
  if (name && name.length > REVIEW_LIMITS.name) errors.author_name = `At most ${REVIEW_LIMITS.name} characters.`;
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { rating, body: text || null, author_name: name } };
}

/** Rating distribution 5★ → 1★ (counts). */
export function ratingBuckets(reviews: { rating: number }[]): number[] {
  const b = [0, 0, 0, 0, 0];
  for (const r of reviews) if (r.rating >= 1 && r.rating <= 5) b[5 - r.rating] += 1;
  return b;
}

export function summarize(reviews: { rating: number }[]): ReviewSummary | null {
  if (reviews.length === 0) return null;
  const sum = reviews.reduce((n, r) => n + r.rating, 0);
  return { count: reviews.length, average: Math.round((sum / reviews.length) * 100) / 100 };
}
