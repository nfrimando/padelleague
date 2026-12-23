"use client";

import { usePlayerDirectory } from "@/lib/usePlayerDirectory";

// Whether the signed-in viewer is a league member (auth email linked to a
// `players` row) or an admin. Members see real names, photos and contact
// details; everyone else sees nicknames (see src/lib/playerPrivacy.ts).
//
// Backed by the module-cached player directory, so many cards on one page
// share a single request.
export function useViewerIsMember(): boolean {
  return usePlayerDirectory().isMember;
}
