"use client";

import type { KeyboardEvent } from "react";
import { colorHex } from "@/lib/courts/colors";
import type { ColorShare, VenueStatus } from "@/lib/courts/types";

/** Marker radius in screen-ish units: area grows with court count. */
export function markerRadius(courts: number): number {
  return 2.6 + 1.7 * Math.sqrt(Math.max(courts, 1));
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const p = (a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${cx} ${cy}L${x0} ${y0}A${r} ${r} 0 ${large} 1 ${x1} ${y1}Z`;
}

/**
 * Status is shown by shape, not only colour:
 *   Open               solid pie of surface colours
 *   Temporarily closed solid, faded
 *   Unconfirmed        hollow ring (colour segments on the ring)
 *   Planned            hollow dashed ring
 *   Closed             faded, dashed outline
 */
export function MarkerShape({
  cx, cy, r, colors, status, strokeScale = 1,
}: {
  cx: number; cy: number; r: number; colors: ColorShare[]; status: VenueStatus; strokeScale?: number;
}) {
  const shares = colors.length ? colors : [{ color: null, count: 1 }];
  const total = shares.reduce((n, s) => n + s.count, 0);
  const hollow = status === "Unconfirmed" || status === "Planned";
  const faded = status === "Closed" || status === "Temporarily closed";
  const sw = 1 * strokeScale;

  if (hollow) {
    const ringW = Math.max(1.6 * strokeScale, r * 0.32);
    const rr = r - ringW / 2;
    const C = 2 * Math.PI * rr;
    const segs = shares.map((s, i) => {
      const len = (s.count / total) * C;
      const offset = shares.slice(0, i).reduce((n, p) => n + (p.count / total) * C, 0);
      return { color: s.color, len, offset };
    });
    return (
      <g transform={`rotate(-90 ${cx} ${cy})`}>
        <circle cx={cx} cy={cy} r={r + sw * 0.6} fill="#0E1523" fillOpacity={0.6} />
        {segs.map((sg, i) => (
          <circle
            key={i}
            cx={cx} cy={cy} r={rr}
            fill="none"
            stroke={colorHex(sg.color)}
            strokeWidth={ringW}
            strokeDasharray={status === "Planned" ? `${1.5 * strokeScale} ${1.2 * strokeScale}` : `${sg.len} ${C - sg.len}`}
            strokeDashoffset={status === "Planned" ? undefined : -sg.offset}
          />
        ))}
      </g>
    );
  }

  const angles = shares.map((s, i) => {
    const before = shares.slice(0, i).reduce((n, p) => n + p.count, 0);
    return [-Math.PI / 2 + (before / total) * Math.PI * 2, -Math.PI / 2 + ((before + s.count) / total) * Math.PI * 2];
  });
  return (
    <g opacity={faded ? 0.4 : 1}>
      {shares.length === 1 ? (
        <circle cx={cx} cy={cy} r={r} fill={colorHex(shares[0].color)} />
      ) : (
        shares.map((s, i) => (
          <path key={i} d={arc(cx, cy, r, angles[i][0], angles[i][1])} fill={colorHex(s.color)} />
        ))
      )}
      <circle
        cx={cx} cy={cy} r={r}
        fill="none"
        stroke={faded ? "#C7D2E4" : "#0E1523"}
        strokeWidth={sw}
        strokeDasharray={status === "Closed" ? `${1.4 * strokeScale} ${1.1 * strokeScale}` : undefined}
      />
    </g>
  );
}

export function VenueMarker({
  x, y, courts, colors, status, label, selected, onSelect, strokeScale = 1,
}: {
  x: number; y: number; courts: number; colors: ColorShare[]; status: VenueStatus; label: string;
  selected: boolean; onSelect: () => void; strokeScale?: number;
}) {
  const r = markerRadius(courts) * strokeScale;
  const onKey = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect();
    }
  };
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={onSelect}
      onKeyDown={onKey}
      className="cursor-pointer outline-none [&:focus-visible>.focus-ring]:opacity-100"
    >
      <title>{label}</title>
      {/* Larger invisible hit area for touch. */}
      <circle cx={x} cy={y} r={Math.max(r + 4 * strokeScale, 9 * strokeScale)} fill="transparent" />
      <MarkerShape cx={x} cy={y} r={r} colors={colors} status={status} strokeScale={strokeScale} />
      <circle
        className="focus-ring"
        cx={x} cy={y} r={r + 2.5 * strokeScale}
        fill="none" stroke="#00C8DC" strokeWidth={1.6 * strokeScale}
        opacity={selected ? 1 : 0}
      />
    </g>
  );
}
