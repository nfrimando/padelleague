import { MapPin, Trophy } from "lucide-react";
import type { Venue } from "@/lib/courts/types";

/** A club's locations (shown only when it has more than one): courts and league matches per site. */
export default function VenueLocations({ venue: v }: { venue: Venue }) {
  if (v.sites.length < 2) return null;
  return (
    <section id="locations" className="rounded-2xl border border-[#687FA3]/15 bg-[#121b2c] p-4 sm:p-5">
      <h2 className="mb-1 text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
        {v.sites.length} locations
      </h2>
      <p className="mb-3 text-xs text-[#8A9BBA]">One club, more than one site. Stats on this page cover all of them.</p>
      <ul className="space-y-2">
        {v.sites.map((s) => {
          return (
            <li key={s.venue_id} className="flex items-center justify-between gap-3 rounded-xl bg-[#0E1523]/60 px-3 py-2.5">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-sm font-bold text-white">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#00C8DC]" aria-hidden="true" /> {s.label}
                  {s.status !== "Open" && <span className="text-xs font-normal text-[#8A9BBA]">· {s.status}</span>}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-[#8A9BBA]">
                  <span>{s.courtsRecorded ? `${s.courtsRecorded} court${s.courtsRecorded === 1 ? "" : "s"}` : "Courts unknown"}</span>
                  {s.leagueMatches > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Trophy className="h-3 w-3" aria-hidden="true" /> {s.leagueMatches} league matches
                    </span>
                  )}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
