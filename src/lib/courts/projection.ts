import type { MapFrame } from "@/components/courts/phMapData";

/** Same projection as scripts/courts/build-ph-map.mjs, so dots line up with the outlines. */
export function project(frame: MapFrame, lng: number, lat: number): [number, number] {
  return [(lng - frame.lngMin) * frame.k * frame.scale, (frame.latMax - lat) * frame.scale];
}

export function inFrame(frame: MapFrame, lng: number, lat: number): boolean {
  return lng >= frame.lngMin && lng <= frame.lngMax && lat >= frame.latMin && lat <= frame.latMax;
}
