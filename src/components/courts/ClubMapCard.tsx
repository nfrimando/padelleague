"use client";

import Link from "next/link";
import { ArrowRight, CalendarDays, Lock, MapPin, MapPinOff, Pencil, Trophy, Users, X } from "lucide-react";
import { VENUE_BACKDROP } from "@/lib/courts/colors";
import { formatExactDate } from "@/lib/courts/dates";
import { accessBadge, courtsCountText, hasApproximateLocation, contributorShort, contributorTooltip, venueTypeTag } from "@/lib/courts/explore";
import { photoUrl } from "@/lib/courts/photos";
import type { Venue } from "@/lib/courts/types";
import { ColorSwatches, StatusPill, VerifiedBadge } from "./bits";

/**
 * The card a map pin opens: the club, how the league has used it, and one obvious way on
 * to the club page. The league is independent of every club, so no booking or directions.
 * Bottom sheet on phones, floating panel on wider screens.
 */
export default function ClubMapCard({
  venue: v,
  siteId,
  onClose,
}: {
  venue: Venue;
  siteId: string;
  onClose: () => void;
}) {
  const site = v.sites.find((s) => s.venue_id === siteId) ?? null;
  const place = [v.city, v.province].filter(Boolean).join(", ") || v.region || "Location unknown";
  const where = [venueTypeTag(v.venue_type), place, hasApproximateLocation(v.venue_type) ? "approximate pin" : null]
    .filter(Boolean)
    .join(" · ");
  const access = accessBadge(v.access);
  const league = v.league && v.league.matches > 0 ? v.league : null;
  const lastPlayed = formatExactDate(league?.lastMatch ?? null);
  const credit = contributorShort(v.contributors);

  return (
    <div
      role="dialog"
      aria-label={v.name}
      className="absolute inset-x-2 bottom-2 z-10 overflow-hidden rounded-2xl border border-[#00C8DC]/25 bg-[#121b2c]/95 shadow-2xl shadow-black/50 backdrop-blur motion-safe:animate-card-in sm:inset-x-auto sm:bottom-auto sm:left-3 sm:top-3 sm:w-80"
    >
      <div className="relative h-20 overflow-hidden sm:h-24" style={{ background: VENUE_BACKDROP }}>
        {v.coverPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl(v.coverPhoto)} alt="" style={{ objectPosition: v.coverFocus ?? undefined }} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0_31px,rgba(255,255,255,0.05)_31px_32px)]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#121b2c] to-transparent" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#0E1523]/80 text-[#C8D3E6] transition-colors hover:bg-[#0E1523] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
        >
          <X size={16} />
        </button>
        <div className="absolute bottom-2 left-3 flex items-center gap-2">
          <StatusPill status={site?.status ?? v.status} />
          {v.verified_at && <VerifiedBadge />}
          {access && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0E1523]/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#C8D3E6]">
              <Lock className="h-2.5 w-2.5" aria-hidden="true" /> {access}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-3 px-4 pb-4 pt-2">
        <div>
          <h3 className="text-lg font-black leading-tight text-white">{v.name}</h3>
          {site && v.sites.length > 1 && (
            <p className="text-xs font-bold text-[#00C8DC]">
              {site.label} site · {v.sites.length} locations
            </p>
          )}
          <p className="mt-0.5 flex items-center gap-1 text-xs text-[#8A9BBA]">
            <MapPin className="h-3 w-3 shrink-0 text-[#687FA3]" aria-hidden="true" /> {where}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#C8D3E6]">
            <span className="inline-flex items-center gap-1.5">
              {courtsCountText(v)} <ColorSwatches colors={v.colors} showUnknown={false} />
            </span>
          </p>
        </div>

        {league ? (
          <div className="grid grid-cols-3 gap-1.5 text-center">
            <MiniStat icon={<Trophy className="h-3 w-3" />} value={league.matches} label="Matches" />
            <MiniStat icon={<Users className="h-3 w-3" />} value={league.players} label="Players" />
            <MiniStat icon={<CalendarDays className="h-3 w-3" />} value={lastPlayed ?? "—"} label="Last played" small />
          </div>
        ) : (
          <p className="rounded-xl bg-[#0E1523]/60 px-3 py-2 text-xs text-[#8A9BBA]">The league hasn&apos;t played here yet.</p>
        )}

        {!v.hasLocation && (
          <div className="flex gap-2.5 rounded-xl border border-dashed border-amber-400/30 bg-amber-400/5 px-3 py-2.5 text-xs">
            <MapPinOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <p className="text-[#C8D3E6]">
              <span className="font-bold text-white">Not on the map yet.</span> We haven&apos;t recorded where this club is.{" "}
              <Link href={`/courts/${v.venue_id}#suggest`} className="font-bold text-[#00C8DC] hover:text-white">
                Add its location
              </Link>
            </p>
          </div>
        )}

        <div className="flex gap-2">
          <Link
            href={`/courts/${v.venue_id}`}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#00C8DC] px-4 py-2.5 text-xs font-black uppercase tracking-[0.15em] text-[#0E1523] transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {league ? "Club page & stats" : "Go to club page"} <ArrowRight size={15} />
          </Link>
          {!v.verified_at && (
            <Link
              href={`/courts/${v.venue_id}#suggest`}
              title="Fix or add details: anyone signed in can edit an unverified club"
              className="flex items-center justify-center gap-1.5 rounded-full border border-[#00C8DC]/40 px-3.5 py-2.5 text-xs font-black uppercase tracking-[0.15em] text-[#00C8DC] transition-colors hover:border-white hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Pencil size={13} aria-hidden="true" /> Edit
            </Link>
          )}
        </div>
        {credit ? (
          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[#C8D3E6]" title={contributorTooltip(v.contributors) ?? undefined}>
            <Users className="h-3 w-3 shrink-0 text-[#00C8DC]" aria-hidden="true" /> {credit}
          </p>
        ) : (
          !v.verified_at && (
            <p className="text-center text-[11px] text-[#8A9BBA]">Know this club? Anyone signed in can add what they know.</p>
          )
        )}

      </div>
    </div>
  );
}

function MiniStat({ icon, value, label, small }: { icon: React.ReactNode; value: string | number; label: string; small?: boolean }) {
  return (
    <div className="rounded-xl bg-[#0E1523]/60 px-2 py-2">
      <div className={`font-black tabular-nums text-white ${small ? "text-xs leading-5" : "text-base leading-5"}`}>{value}</div>
      <div className="mt-0.5 flex items-center justify-center gap-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#687FA3]">
        <span aria-hidden="true">{icon}</span>
        {label}
      </div>
    </div>
  );
}
