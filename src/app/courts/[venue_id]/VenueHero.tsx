import { CalendarDays, Lock, MapPin, Pencil } from "lucide-react";
import { ColorSwatches, StatusPill, VerifiedBadge } from "@/components/courts/bits";
import { VENUE_BACKDROP } from "@/lib/courts/colors";
import { formatPartialDate } from "@/lib/courts/dates";
import { accessBadge, courtsCountText, contributorFull, contributorTooltip, venueTypeTag } from "@/lib/courts/explore";
import { photoUrl } from "@/lib/courts/photos";
import type { Venue } from "@/lib/courts/types";
import VenueAdminLink from "./VenueAdminLink";

/** Name, place and status over the club backdrop (or its cover photo). */
export default function VenueHero({ venue: v }: { venue: Venue }) {
  const where = [v.city, v.province, v.region].filter(Boolean).join(", ");
  const typeTag = venueTypeTag(v.venue_type);
  const access = accessBadge(v.access);
  const opened = formatPartialDate(v.opened_on, v.opened_precision);

  return (
    <header className="relative overflow-hidden rounded-3xl border border-[#687FA3]/15 bg-[#121b2c]">
      <div className="absolute inset-0" style={{ background: VENUE_BACKDROP }} aria-hidden="true" />
      {v.coverPhoto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl(v.coverPhoto)} alt="" style={{ objectPosition: v.coverFocus ?? undefined }} className="absolute inset-0 h-full w-full object-cover" />
      )}
      {/* Faint court lines */}
      <svg className={`absolute -right-10 ${v.coverPhoto ? "hidden" : ""} top-1/2 h-[140%] -translate-y-1/2 opacity-[0.12]`} viewBox="0 0 200 100" aria-hidden="true">
        <rect x="1" y="1" width="198" height="98" fill="none" stroke="white" strokeWidth="1.2" />
        <line x1="100" y1="1" x2="100" y2="99" stroke="white" strokeWidth="1.5" />
        <line x1="30" y1="1" x2="30" y2="99" stroke="white" strokeWidth="1" />
        <line x1="170" y1="1" x2="170" y2="99" stroke="white" strokeWidth="1" />
        <line x1="30" y1="50" x2="170" y2="50" stroke="white" strokeWidth="1" />
      </svg>
      <div className={`absolute inset-0 bg-gradient-to-t ${v.coverPhoto ? "from-[#0E1523] via-[#0E1523]/60 to-[#0E1523]/10" : "from-[#0E1523]/90 via-[#0E1523]/40 to-transparent"}`} aria-hidden="true" />

      <div className="relative flex flex-col gap-4 p-5 pt-16 sm:p-7 sm:pt-24">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={v.status} />
          {v.verified_at && <VerifiedBadge />}
          {typeTag && (
            <span className="rounded-full bg-[#0E1523]/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#C8D3E6]">
              {typeTag}
            </span>
          )}
          {access && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0E1523]/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#C8D3E6]">
              <Lock className="h-2.5 w-2.5" aria-hidden="true" /> {access}
            </span>
          )}
          <VenueAdminLink venueId={v.venue_id} />
        </div>
        <div>
          <h1 className="text-3xl font-black italic uppercase leading-none tracking-tighter text-white sm:text-5xl">{v.name}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#C8D3E6]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#00C8DC]" aria-hidden="true" /> {where || "Location unknown"}
            </span>
            <span className="inline-flex items-center gap-2">
              {courtsCountText(v)} <ColorSwatches colors={v.colors} showUnknown={false} />
            </span>
            {opened && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5 text-[#687FA3]" aria-hidden="true" /> Since {opened}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {v.verified_at ? null : (
            // Opens the editor in VenueImprove (it listens for #suggest).
            <a
              href="#suggest"
              title="Anyone signed in can edit an unverified club. Changes show at once."
              className="inline-flex items-center gap-2 rounded-full bg-[#00C8DC] px-4 py-2 text-xs font-black uppercase tracking-[0.15em] text-[#0E1523] transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit this club
            </a>
          )}
          {contributorFull(v.contributors) ? (
            <span className="text-xs text-[#C8D3E6]/80" title={contributorTooltip(v.contributors) ?? undefined}>
              {contributorFull(v.contributors)}
            </span>
          ) : (
            !v.verified_at && <span className="text-xs text-[#C8D3E6]/80">Unverified: help fill it in</span>
          )}
        </div>
      </div>
    </header>
  );
}
