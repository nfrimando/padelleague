"use client";

import Link from "next/link";
import { Lock, MapPin, Trophy } from "lucide-react";
import { venueGradient } from "@/lib/courts/colors";
import { photoUrl } from "@/lib/courts/photos";
import { accessBadge, courtsCountText } from "@/lib/courts/explore";
import type { Venue } from "@/lib/courts/types";
import { ColorSwatches, StatusPill } from "./bits";
import { Stars } from "./community";

/** One venue in the /courts grid. The whole card links to its page. */
export default function VenueTile({ venue: v, index = 0 }: { venue: Venue; index?: number }) {
  const where = [v.city, v.province].filter(Boolean).join(", ") || v.region || "Location unknown";
  const access = accessBadge(v.access);
  const league = v.league && v.league.matches > 0 ? v.league : null;

  return (
    <Link
      href={`/courts/${v.venue_id}`}
      style={{ animationDelay: `${Math.min(index, 12) * 30}ms` }}
      className={`group flex w-full flex-col overflow-hidden rounded-2xl border border-[#687FA3]/15 bg-[#121b2c] transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[#00C8DC]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 motion-safe:animate-card-in ${
        v.status === "Closed" ? "opacity-60" : ""
      }`}
    >
      <div className="relative h-20 shrink-0 overflow-hidden" style={{ background: venueGradient(v.colors) }}>
        {v.coverPhoto ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(v.coverPhoto)} alt="" loading="lazy"
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E1523]/80 to-transparent" />
          </>
        ) : (
          <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_31px,rgba(255,255,255,0.05)_31px_32px)]" />
        )}
        <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2">
          <StatusPill status={v.status} colors={v.colors} />
          {access && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0E1523]/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#C8D3E6]">
              <Lock className="h-2.5 w-2.5" /> {access}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-3.5 pb-3.5 pt-3">
        <div className="min-w-0">
          <h3 className="truncate text-[15px] font-bold leading-tight text-white group-hover:text-[#00C8DC]">{v.name}</h3>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-[#8A9BBA]">
            <MapPin className="h-3 w-3 shrink-0 text-[#687FA3]" aria-hidden="true" />
            {where}
          </p>
          {v.rating && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#C8D3E6]">
              <Stars value={v.rating.average} size={11} />
              <span className="tabular-nums">{v.rating.average.toFixed(1)}</span>
              <span className="text-[#687FA3]">({v.rating.count})</span>
            </p>
          )}
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs text-[#8A9BBA]">
          <span className="flex items-center gap-2">
            {courtsCountText(v)}
            <ColorSwatches colors={v.colors} showUnknown={false} />
          </span>
          {league && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-[#00C8DC]/25 bg-[#00C8DC]/10 px-2 py-0.5 text-[11px] font-bold text-[#00C8DC]"
              title={`${league.matches} league matches played here`}
            >
              <Trophy className="h-3 w-3" aria-hidden="true" />
              {league.matches} match{league.matches === 1 ? "" : "es"}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
