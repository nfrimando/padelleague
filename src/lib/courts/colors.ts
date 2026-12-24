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

/**
 * A soft gradient in the venue's court colours, used where a photo would go.
 * Unknown colours fall back to the brand slate/cyan.
 */
export function venueGradient(colors: { color: SurfaceColor | null }[]): string {
  const known = colors.map((c) => c.color).filter((c): c is SurfaceColor => !!c && c !== "Black");
  const stops = known.length ? known.slice(0, 3).map((c) => SURFACE_HEX[c]) : ["#00C8DC", "#26375A"];
  if (stops.length === 1) stops.push("#26375A");
  const list = stops.map((hex, i) => `${hex}${i === 0 ? "55" : "33"} ${Math.round((i / (stops.length - 1)) * 100)}%`).join(", ");
  return `linear-gradient(135deg, ${list})`;
}
