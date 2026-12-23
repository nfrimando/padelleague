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
  Black: "#0A0A0A",
  Other: "#EAB308",
};
export const UNKNOWN_HEX = "#4A5A78";

export function colorHex(c: SurfaceColor | null): string {
  return c ? SURFACE_HEX[c] : UNKNOWN_HEX;
}
