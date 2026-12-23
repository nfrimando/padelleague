"use client";

import Link from "next/link";
import type { PartnerStat } from "@/lib/useDashboardStats";

type Props = {
  partners: PartnerStat[];
  loading: boolean;
  hrefFor: (playerId: string | number) => string;
};

/** Top partners by matches played, with the pair's W–L record. */
export default function PartnersCard({ partners, loading, hrefFor }: Props) {
  if (!loading && partners.length === 0) return null;

  return (
    <div className="bg-[#162032] border-y sm:border border-[#687FA3]/10 sm:rounded-3xl">
      <div className="px-6 pt-5 pb-3">
        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[#687FA3]">
          Most Played Partners
        </span>
      </div>

      <div
        className="flex gap-2 px-6 pb-5 overflow-x-auto"
        style={{ scrollbarWidth: "none" }}
      >
        {loading
          ? [1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-9 w-32 rounded-full bg-[#1a2540] animate-pulse shrink-0"
              />
            ))
          : partners.map((stat) => {
              const p = stat.player;
              const label = p.nickname || p.name || "?";
              return (
                <Link
                  key={String(p.player_id)}
                  href={hrefFor(p.player_id)}
                  className="shrink-0 flex items-center gap-2 bg-[#1a2540] border border-[#687FA3]/10 hover:border-[#00C8DC]/30 rounded-full pl-2 pr-3 py-1.5 transition-colors group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
                >
                  {p.image_link ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.image_link}
                      alt={p.name}
                      className="w-6 h-6 rounded-full object-cover border border-[#687FA3]/20 shrink-0"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-full bg-[#162032] border border-[#687FA3]/20 flex items-center justify-center shrink-0">
                      <span className="text-[9px] font-black text-[#687FA3]">
                        {label[0]?.toUpperCase() ?? "?"}
                      </span>
                    </div>
                  )}
                  <span className="text-xs font-bold text-white/80 group-hover:text-[#00C8DC] transition-colors whitespace-nowrap">
                    {label}
                  </span>
                  <span className="text-[10px] text-[#687FA3] whitespace-nowrap tabular-nums">
                    {stat.wins}W–{stat.losses}L
                  </span>
                </Link>
              );
            })}
      </div>
    </div>
  );
}
