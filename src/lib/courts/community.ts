// Community content on venue pages: photos. Shared by the API routes (authoritative)
// and the forms (instant feedback).
export const PHOTO_LIMITS = { caption: 200, credit: 40, perDay: 12, pendingPerUser: 20 };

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
