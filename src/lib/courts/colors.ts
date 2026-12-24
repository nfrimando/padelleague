import type { SurfaceColor } from "./types";

// Court surface colours as dots on a dark background. `null` = colour not recorded.
export const SURFACE_HEX: Record<SurfaceColor, string> = {
  Blue: "#3B82F6",
  Green: "#22C55E",
  Pink: "#EC4899",
  Red: "#EF4444",
  Grey: "#A1A1AA",
  Purple: "#A855F7",
  Orange: "#F97316",
  Terracotta: "#C4623F",
  Black: "#0A0A0A",
  Other: "#EAB308",
};
export const UNKNOWN_HEX = "#4A5A78";

export function colorHex(c: SurfaceColor | null): string {
  return c ? SURFACE_HEX[c] : UNKNOWN_HEX;
}

/** The header backdrop for a club without a cover photo: the same brand gradient for every club. */
export const VENUE_BACKDROP = "linear-gradient(135deg, rgba(0,200,220,0.22) 0%, rgba(38,55,90,0.35) 60%, rgba(18,27,44,0.2) 100%)";
