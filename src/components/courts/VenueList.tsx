"use client";

import { MapPin } from "lucide-react";
import type { Venue } from "@/lib/courts/types";
import { ColorSwatches, StatusPill } from "./bits";

function courtsText(v: Venue): string {
  if (v.courtsRecorded === 0) return "Court count unknown";
  const rec = `${v.courtsRecorded} court${v.courtsRecorded === 1 ? "" : "s"}`;
  if (v.status === "Open" && v.courtsOpen !== v.courtsRecorded) return `${rec} · ${v.courtsOpen} open`;
  return rec;
}

export default function VenueList({
  venues,
  selectedId,
  onSelect,
}: {
  venues: Venue[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (venues.length === 0) {
    return <p className="rounded-xl border border-[#22304a] p-6 text-center text-sm text-[#8A9BBA]">No venues match these filters.</p>;
  }
  return (
    <ul className="divide-y divide-[#162032] overflow-hidden rounded-xl border border-[#22304a] bg-[#0E1523]" aria-label="Venues">
      {venues.map((v) => {
        const where = [v.city, v.province].filter(Boolean).join(", ");
        return (
          <li key={v.venue_id}>
            <button
              type="button"
              onClick={() => onSelect(v.venue_id)}
              aria-current={selectedId === v.venue_id ? "true" : undefined}
              className={`flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-[#121c2e] focus-visible:bg-[#121c2e] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#00C8DC] ${
                selectedId === v.venue_id ? "bg-[#121c2e]" : ""
              } ${v.status === "Closed" ? "opacity-70" : ""}`}
            >
              <span className="flex w-full items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-white">{v.name}</span>
                  <span className="block truncate text-xs text-[#8A9BBA]">{where || "Location unknown"}{v.region ? ` · ${v.region}` : ""}</span>
                </span>
                <StatusPill status={v.status} colors={v.colors} />
              </span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#8A9BBA]">
                <span>{courtsText(v)}</span>
                <ColorSwatches colors={v.colors} />
                {!v.hasLocation && (
                  <span className="inline-flex items-center gap-1 text-[#687FA3]">
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    Location pending
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
