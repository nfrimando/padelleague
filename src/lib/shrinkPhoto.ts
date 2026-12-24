"use client";

/**
 * The largest square in a w×h image, placed like CSS `object-fit: cover; object-position: x% y%`
 * would place it: x% of the spare width sits left of the square, y% of the spare height above.
 */
export function squareCrop(w: number, h: number, focus: { x: number; y: number }) {
  const side = Math.min(w, h);
  const pct = (n: number) => Math.max(0, Math.min(100, n)) / 100;
  return { sx: Math.round((w - side) * pct(focus.x)), sy: Math.round((h - side) * pct(focus.y)), sw: side, sh: side };
}

export type ShrunkPhoto = { blob: Blob; type: "image/webp" | "image/jpeg"; width: number; height: number };

/**
 * Resize an image in the browser and encode it as WebP (JPEG where the browser can't encode WebP).
 *
 * - `maxEdge`: longest side after resizing.
 * - `square`: crop to a square first. `focus` (object-position percentages, 50/50 = centre) picks
 *   which part stays, with the same maths as CSS `object-position`, so the crop matches a preview
 *   rendered with `object-fit: cover`.
 */
export async function shrinkPhoto(
  file: Blob,
  { maxEdge, square = false, focus = { x: 50, y: 50 } }: { maxEdge: number; square?: boolean; focus?: { x: number; y: number } },
): Promise<ShrunkPhoto> {
  const bitmap = await createImageBitmap(file);
  const { sx, sy, sw, sh } = square
    ? squareCrop(bitmap.width, bitmap.height, focus)
    : { sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height };
  const scale = Math.min(1, maxEdge / Math.max(sw, sh));
  const width = Math.round(sw * scale);
  const height = Math.round(sh * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);
  bitmap.close();
  const encode = (type: string, q: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  let blob = await encode("image/webp", 0.82);
  let type: "image/webp" | "image/jpeg" = "image/webp";
  // Safari < 17 can't encode WebP and silently returns PNG.
  if (!blob || blob.type !== "image/webp") {
    blob = await encode("image/jpeg", 0.85);
    type = "image/jpeg";
  }
  if (!blob) throw new Error("Couldn't process that image.");
  return { blob, type, width, height };
}
