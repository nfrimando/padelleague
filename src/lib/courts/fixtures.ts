// DEVELOPMENT ONLY. Fake coordinates so the map can be built and checked before real
// locations are filled in. They are laid out on an obvious grid (not near the real venues),
// exist only in memory, and are never written anywhere.
//
// Enabled only when BOTH are true:
//   - NODE_ENV !== "production"   (so `next build` / Vercel can never use them)
//   - COURTS_FAKE_COORDS=1        (opt-in, in your shell, not in .env files)

import type { Venue } from "./types";

export function fakeCoordsEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.COURTS_FAKE_COORDS === "1";
}

export function withFakeCoords(venues: Venue[]): Venue[] {
  if (!fakeCoordsEnabled()) return venues;
  let ncr = 0;
  let other = 0;
  return venues.map((v) => {
    if (v.hasLocation) return v;
    let lat: number, lng: number;
    if (v.region === "NCR") {
      // 4-column grid inside the Metro Manila inset frame.
      lat = 14.74 - Math.floor(ncr / 4) * 0.08;
      lng = 120.95 + (ncr % 4) * 0.055;
      ncr++;
    } else {
      // Diagonal line across the archipelago — plainly not real.
      lat = 18.5 - other * 0.8;
      lng = 119.0 + other * 0.38;
      other++;
    }
    return { ...v, latitude: lat, longitude: lng, hasLocation: true, fakeLocation: true };
  });
}
