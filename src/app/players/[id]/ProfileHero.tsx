"use client";

import { useState } from "react";
import ImageLightbox from "@/components/ImageLightbox";
import { COUNTRY_LIST } from "@/lib/countries";
import { countryToFlag } from "@/lib/utils";
import type { Player } from "@/lib/types";

function StatPill({
  label,
  value,
  highlight,
  tooltip,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  tooltip?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-0.5 py-4 px-2">
      <span
        className={`text-3xl font-black tracking-tighter tabular-nums ${highlight ? "text-[#00C8DC]" : "text-white"}`}
      >
        {value}
      </span>
      <span
        className="text-[9px] font-black uppercase tracking-[0.2em] text-[#687FA3]"
        title={tooltip}
      >
        {label}
      </span>
    </div>
  );
}

function initialsOf(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?"
  );
}

type Props = {
  player: Player;
  rating: number | null;
  matchCount: number;
  wins: number;
  winRate: number;
  loading: boolean;
};

/**
 * Identity, current rating and headline stats. `player` already has identity
 * applied, so photo/side/country/phone are only present for member viewers.
 */
export default function ProfileHero({
  player,
  rating,
  matchCount,
  wins,
  winRate,
  loading,
}: Props) {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const photo =
    player.image_link && player.image_link !== "null" ? player.image_link : null;
  const showNickname =
    !!player.nickname && player.nickname.trim() !== player.name.trim();
  const side = player.preferred_side
    ? `${player.preferred_side.charAt(0).toUpperCase()}${player.preferred_side.slice(1)} ${player.preferred_side === "both" ? "sides" : "side"}`
    : null;
  const country = player.country
    ? (COUNTRY_LIST.find((c) => c.code === player.country) ?? null)
    : null;
  const phone =
    player.phone_country_code && player.phone_number
      ? {
          label: `${player.phone_country_code} ${player.phone_number}`,
          href: `https://wa.me/${player.phone_country_code.replace("+", "")}${player.phone_number}`,
        }
      : null;

  return (
    <div className="bg-[#162032] border-y sm:border border-[#687FA3]/10 sm:rounded-3xl overflow-hidden">
      <div className="px-6 pt-6 pb-5 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
        <div className="shrink-0">
          {photo ? (
            <>
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="cursor-zoom-in block rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
                aria-label="View enlarged photo"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo}
                  alt={player.name}
                  className="w-16 h-16 rounded-full border-2 border-[#00C8DC]/30 shadow-lg object-cover"
                />
              </button>
              <ImageLightbox
                isOpen={lightboxOpen}
                onClose={() => setLightboxOpen(false)}
                src={photo}
                alt={player.name}
              />
            </>
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#1a2540] border border-[#687FA3]/20 flex items-center justify-center">
              <span className="text-xl font-black text-[#687FA3]">
                {initialsOf(player.name)}
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-[#687FA3] text-[10px] font-black uppercase tracking-[0.3em] mb-1">
            Player Profile
          </p>
          <h1 className="text-2xl sm:text-3xl font-black italic uppercase tracking-tighter leading-none truncate text-white">
            {player.name}
          </h1>
          {(showNickname || side) && (
            <p className="text-[#687FA3] text-sm mt-1 flex items-center gap-1.5 flex-wrap">
              {showNickname && <span>&ldquo;{player.nickname}&rdquo;</span>}
              {showNickname && side && (
                <span className="text-[#687FA3]/40">·</span>
              )}
              {side && <span>{side}</span>}
            </p>
          )}
        </div>

        <div className="shrink-0 flex sm:flex-col items-baseline sm:items-end gap-2">
          {loading ? (
            <div className="h-8 w-20 rounded-lg bg-[#1a2540] animate-pulse" />
          ) : (
            <p className="text-[#00C8DC] text-3xl font-black tracking-tighter leading-none tabular-nums">
              {rating !== null ? rating.toFixed(2) : "—"}
            </p>
          )}
          <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
            Current Rating
          </p>
        </div>
      </div>

      <div className="border-t border-[#687FA3]/10 grid grid-cols-3 divide-x divide-[#687FA3]/10">
        <StatPill
          label="Matches"
          value={loading ? "…" : String(matchCount)}
          tooltip="Completed matches only. Forfeited and cancelled matches are excluded."
        />
        <StatPill label="Wins" value={loading ? "…" : String(wins)} />
        <StatPill
          label="Win Rate"
          value={loading ? "…" : `${winRate}%`}
          highlight
        />
      </div>

      {(country || phone) && (
        <div className="border-t border-[#687FA3]/10 px-6 py-3 flex items-center gap-3 flex-wrap text-xs text-[#687FA3]">
          {country && (
            <span className="flex items-center gap-1.5">
              <span>{countryToFlag(country.code)}</span>
              <span>{country.name}</span>
            </span>
          )}
          {country && phone && <span className="text-[#687FA3]/40">·</span>}
          {phone && (
            <a
              href={phone.href}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#00C8DC] transition-colors"
            >
              {phone.label}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
