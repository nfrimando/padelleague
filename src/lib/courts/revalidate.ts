import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { COURTS_CACHE_TAG } from "./data";

/** Make court-map writes visible at once instead of after the 5-minute revalidate. */
export function revalidateCourts(...venueIds: (string | null | undefined)[]) {
  revalidateTag(COURTS_CACHE_TAG, { expire: 0 });
  revalidatePath("/courts");
  for (const id of venueIds) if (id) revalidatePath(`/courts/${id}`);
}
