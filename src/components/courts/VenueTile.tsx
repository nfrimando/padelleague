"use client";

import Link from "next/link";
import { Lock, MapPin, Pencil, Trophy, Users } from "lucide-react";
import { VENUE_BACKDROP } from "@/lib/courts/colors";
import { photoUrl } from "@/lib/courts/photos";
import { accessBadge, courtsCountText, contributorShort, contributorTooltip, venueTypeTag } from "@/lib/courts/explore";
import type { Venue } from "@/lib/courts/types";
import { ColorSwatches, StatusPill, VerifiedBadge } from "./bits";

/**
 * One club in the /courts grid. With `onSelect` the whole card focuses the club on the map
 * (whose card links to the club page); without it (no coordinates yet) it links to the page.
 */
export default function VenueTile({
  venue: v,
  index = 0,
  selected = false,
  onSelect,
}: {
  venue: Venue;
  index?: number;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const place = [v.city, v.province].filter(Boolean).join(", ") || v.region || "Location unknown";
  const where = [venueTypeTag(v.venue_type), place].filter(Boolean).join(" · ");
  const access = accessBadge(v.access);
  const league = v.league && v.league.matches > 0 ? v.league : null;
  const credit = contributorShort(v.contributors);
  const creditTip = contributorTooltip(v.contributors);

  const className = `group flex w-full flex-col overflow-hidden rounded-2xl border bg-[#121b2c] text-left ${
    selected ? "border-[#00C8DC]/70 ring-1 ring-[#00C8DC]/40" : "border-[#687FA3]/15"
  } transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[#00C8DC]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 motion-safe:animate-card-in ${
    v.status === "Closed" ? "opacity-60" : ""
  }`;
  const style = { animationDelay: `${Math.min(index, 12) * 30}ms` };
  const body = (
    <>
      <div className="relative h-20 shrink-0 overflow-hidden" style={{ background: VENUE_BACKDROP }}>
        {v.coverPhoto ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl(v.coverPhoto)} alt="" loading="lazy" style={{ objectPosition: v.coverFocus ?? undefined }}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0E1523]/80 to-transparent" />
          </>
        ) : (
          <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_31px,rgba(255,255,255,0.05)_31px_32px)]" />
        )}
        <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <StatusPill status={v.status} />
            {v.verified_at && <VerifiedBadge compact />}
          </span>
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
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs text-[#8A9BBA]">
          <span className="flex items-center gap-2">
            {courtsCountText(v)}
            <ColorSwatches colors={v.colors} showUnknown={false} />
          </span>
          {v.sites.length > 1 && <span className="text-[11px] text-[#687FA3]">{v.sites.length} locations</span>}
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
        {credit ? (
          <p
            className="flex items-center gap-1.5 truncate border-t border-[#687FA3]/10 pt-2 text-[11px] text-[#C8D3E6]"
            title={creditTip ?? undefined}
          >
            <Users className="h-3 w-3 shrink-0 text-[#00C8DC]" aria-hidden="true" />
            <span className="truncate">{credit}</span>
          </p>
        ) : (
          !v.verified_at && (
            <p className="flex items-center gap-1.5 truncate border-t border-[#687FA3]/10 pt-2 text-[11px] text-[#8A9BBA]">
              <Pencil className="h-3 w-3 shrink-0 text-[#687FA3]" aria-hidden="true" />
              <span className="truncate">Know this club? Add what you know</span>
            </p>
          )
        )}
      </div>
    </>
  );

  return onSelect ? (
    <button type="button" onClick={onSelect} aria-pressed={selected} style={style} className={className}>
      {body}
      <span className="sr-only">Show on the map</span>
    </button>
  ) : (
    <Link href={`/courts/${v.venue_id}`} style={style} className={className}>
      {body}
    </Link>
  );
}
