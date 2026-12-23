"use client";

import { INSET_CITY_PATHS, INSET_FRAME, INSET_LAND_PATHS, MAIN_FRAME, REGION_PATHS } from "./phMapData";
import { VenueMarker, markerRadius } from "./VenueMarker";
import { inFrame, project } from "@/lib/courts/projection";
import type { Venue } from "@/lib/courts/types";

// Where the Metro Manila inset sits inside the main map (empty sea west of Luzon).
const INSET_BOX = { x: 8, y: 46, w: 132 };
const INSET_SCALE = INSET_BOX.w / INSET_FRAME.width;
const INSET_BOX_H = INSET_FRAME.height * INSET_SCALE;

function markerLabel(v: Venue): string {
  const where = [v.city, v.province].filter(Boolean).join(", ");
  const courts = `${v.courtsRecorded} court${v.courtsRecorded === 1 ? "" : "s"} recorded`;
  return `${v.name}${where ? `, ${where}` : ""}. ${v.status}. ${courts}.`;
}

export default function CourtsMap({
  venues,
  totalVenues,
  selectedId,
  onSelect,
}: {
  venues: Venue[];
  totalVenues: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const located = venues.filter((v) => v.hasLocation && v.latitude != null && v.longitude != null);
  const inInset = located.filter((v) => inFrame(INSET_FRAME, v.longitude!, v.latitude!));
  const onMain = located.filter((v) => !inInset.includes(v));
  // Draw big markers first so small ones stay clickable on top.
  const order = (a: Venue, b: Venue) => b.courtsRecorded - a.courtsRecorded;

  // Metro Manila outline box on the main map, and the leader line to the inset.
  const [mx0, my0] = project(MAIN_FRAME, INSET_FRAME.lngMin, INSET_FRAME.latMax);
  const [mx1, my1] = project(MAIN_FRAME, INSET_FRAME.lngMax, INSET_FRAME.latMin);
  const fake = located.some((v) => v.fakeLocation);

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${MAIN_FRAME.width} ${MAIN_FRAME.height}`}
        className="block h-auto w-full max-h-[78vh]"
        role="group"
        aria-label={`Map of padel venues in the Philippines. ${located.length} of ${totalVenues} venues have a location. The list has every venue.`}
      >
        <defs>
          <radialGradient id="courts-sea" cx="55%" cy="45%" r="75%">
            <stop offset="0%" stopColor="#111B2C" />
            <stop offset="100%" stopColor="#0E1523" />
          </radialGradient>
        </defs>
        <rect width={MAIN_FRAME.width} height={MAIN_FRAME.height} fill="url(#courts-sea)" rx={12} />
        <g aria-hidden="true">
          {REGION_PATHS.map((r) => (
            <path key={r.name} d={r.d} fill="#1D2B45" stroke="#2F4469" strokeWidth={0.5} strokeLinejoin="round" />
          ))}
        </g>

        {/* Inset locator */}
        <g aria-hidden="true">
          <rect x={mx0} y={my0} width={mx1 - mx0} height={my1 - my0} fill="none" stroke="#00C8DC" strokeOpacity={0.6} strokeWidth={0.8} />
          <line
            x1={mx0} y1={my1}
            x2={INSET_BOX.x + INSET_BOX.w} y2={INSET_BOX.y + INSET_BOX_H}
            stroke="#00C8DC" strokeOpacity={0.35} strokeWidth={0.6} strokeDasharray="2 2"
          />
        </g>

        {onMain.sort(order).map((v) => {
          const [x, y] = project(MAIN_FRAME, v.longitude!, v.latitude!);
          return (
            <VenueMarker
              key={v.venue_id}
              x={x} y={y}
              courts={v.courtsRecorded}
              colors={v.colors}
              status={v.status}
              label={markerLabel(v)}
              selected={selectedId === v.venue_id}
              onSelect={() => onSelect(v.venue_id)}
            />
          );
        })}

        {/* Metro Manila inset */}
        <g>
          <rect
            x={INSET_BOX.x - 1} y={INSET_BOX.y - 15}
            width={INSET_BOX.w + 2} height={INSET_BOX_H + 16}
            rx={6} fill="#0B111C" stroke="#26375A" strokeWidth={0.8}
          />
          <text
            x={INSET_BOX.x + 5} y={INSET_BOX.y - 5}
            fill="#687FA3" fontSize={7.5} fontWeight={700} letterSpacing={1.2}
            aria-hidden="true"
          >
            METRO MANILA
          </text>
          <svg
            x={INSET_BOX.x} y={INSET_BOX.y}
            width={INSET_BOX.w} height={INSET_BOX_H}
            viewBox={`0 0 ${INSET_FRAME.width} ${INSET_FRAME.height}`}
            overflow="hidden"
          >
            <g aria-hidden="true">
              {INSET_LAND_PATHS.map((p) => (
                <path key={p.name} d={p.d} fill="#172338" />
              ))}
              {INSET_CITY_PATHS.map((p) => (
                <path key={p.name} d={p.d} fill="#1D2B45" stroke="#33496F" strokeWidth={1.1} strokeLinejoin="round" />
              ))}
            </g>
            {inInset.sort(order).map((v) => {
              const [x, y] = project(INSET_FRAME, v.longitude!, v.latitude!);
              return (
                <VenueMarker
                  key={v.venue_id}
                  x={x} y={y}
                  courts={v.courtsRecorded}
                  colors={v.colors}
                  status={v.status}
                  label={markerLabel(v)}
                  selected={selectedId === v.venue_id}
                  onSelect={() => onSelect(v.venue_id)}
                  strokeScale={1 / INSET_SCALE}
                />
              );
            })}
          </svg>
        </g>

        {fake && (
          <text x={MAIN_FRAME.width - 10} y={MAIN_FRAME.height - 12} textAnchor="end" fill="#F59E0B" fontSize={11} fontWeight={700}>
            DEV: FAKE COORDINATES
          </text>
        )}
      </svg>

      {located.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="max-w-xs rounded-xl border border-[#22304a] bg-[#0E1523]/90 px-5 py-4 text-center backdrop-blur">
            <p className="text-sm font-semibold text-white">Locations coming soon</p>
            <p className="mt-1 text-xs leading-relaxed text-[#8A9BBA]">
              {venues.length > 0
                ? `We're confirming exact locations. All ${venues.length} venue${venues.length === 1 ? " is" : "s are"} in the list.`
                : "No venues match these filters."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Legend sizes reused by the page. */
export const LEGEND_SIZES = [1, 3, 6].map((n) => ({ courts: n, r: markerRadius(n) }));
