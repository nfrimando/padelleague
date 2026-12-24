// Venue photos live in the public `venue-photos` bucket at "<venue_id>/<uuid>.webp".
export const VENUE_PHOTOS_BUCKET = "venue-photos";

/** Longest edge after the browser resizes an upload. */
export const PHOTO_MAX_EDGE = 1600;
export const PHOTO_MAX_BYTES = 3 * 1024 * 1024;

export function photoUrl(path: string): string {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  return `${base}/storage/v1/object/public/${VENUE_PHOTOS_BUCKET}/${path}`;
}

/** CSS object-position for a photo's focal point (percentages; 50/50 = centre). */
export function photoFocus(x: number | null | undefined, y: number | null | undefined): string {
  const clamp = (n: number | null | undefined) => Math.max(0, Math.min(100, Math.round(Number(n ?? 50))));
  return `${clamp(x)}% ${clamp(y)}%`;
}
