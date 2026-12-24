"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import {
  formatMatchDate,
  formatMatchTime,
  seasonBadgeFromEvent,
} from "@/lib/utils";
import { MatchWithTeams } from "@/lib/types";
import { useViewerIsMember } from "@/lib/useViewerIsMember";
import ImageLightbox from "./ImageLightbox";

interface MatchCardProps {
  match: MatchWithTeams;
  highlightPlayerId?: string | number;
  seasonLabel?: string;
}

type Team = MatchWithTeams["teams"][number];
type TeamPlayer = Team["player_1"];

// ─── Avatars ──────────────────────────────────────────────────────────────────

const initialsOf = (player: TeamPlayer | undefined) =>
  (player?.nickname || player?.name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

const AVATAR_SIZE = "h-10 w-10 sm:h-11 sm:w-11";

function PlayerAvatar({
  player,
  canSeePrivatePhotos,
  className = "",
}: {
  player: TeamPlayer | undefined;
  canSeePrivatePhotos: boolean;
  className?: string;
}) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const name = player?.nickname || player?.name || "?";
  // Photos are member-only (see src/lib/playerPrivacy.ts).
  const photo =
    player?.image_link && player.image_link !== "null" && canSeePrivatePhotos
      ? player.image_link
      : null;

  const ring = "rounded-full ring-2 ring-[#0E1523]";

  if (photo) {
    return (
      <>
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          className={`${AVATAR_SIZE} ${ring} ${className} shrink-0 cursor-zoom-in overflow-hidden bg-[#22304a] focus:outline-none focus-visible:ring-[#00C8DC]`}
          aria-label={`View photo of ${name}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt={name} className="h-full w-full object-cover" />
        </button>
        <ImageLightbox
          isOpen={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          src={photo}
          alt={name}
        />
      </>
    );
  }

  return (
    <span
      title={name}
      className={`${AVATAR_SIZE} ${ring} ${className} shrink-0 inline-flex items-center justify-center bg-[#22304a] text-[11px] font-black text-[#687FA3]`}
    >
      {initialsOf(player)}
    </span>
  );
}

// ─── Names ────────────────────────────────────────────────────────────────────

function PlayerName({
  player,
  isSelected,
}: {
  player: TeamPlayer | undefined;
  isSelected: boolean;
}) {
  const name = player?.name || "TBD";
  if (player?.player_id === null || player?.player_id === undefined) {
    return <span>{name}</span>;
  }
  return (
    <Link
      href={`/players/${encodeURIComponent(String(player.player_id))}`}
      className={isSelected ? "text-[#00C8DC]" : "hover:text-[#00C8DC] transition-colors"}
    >
      {name}
    </Link>
  );
}

// ─── Misc ─────────────────────────────────────────────────────────────────────

function YoutubeIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1C24 15.9 24 12 24 12s0-3.9-.5-5.8zM9.75 15.5V8.5l6.5 3.5-6.5 3.5z" />
    </svg>
  );
}

function YoutubeLink({ href, size }: { href: string; size: number }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      aria-label="Watch on YouTube"
      className="text-[#687FA3]/60 hover:text-red-400 transition-colors"
    >
      <YoutubeIcon size={size} />
    </a>
  );
}

const STATUS_PILL: Record<string, string> = {
  scheduled: "bg-sky-400/10 text-sky-300",
  assigned: "bg-sky-400/10 text-sky-300",
  forfeit: "bg-rose-400/10 text-rose-300",
  // A faint red, weaker than forfeit: cancelling is noticed, not shouted.
  cancelled: "bg-rose-400/[0.07] text-rose-300/75",
};

/** A member-posted score not confirmed yet (or disputed). */
const REPORT_PILL = "bg-amber-400/10 text-amber-300";

// ─── Team row ─────────────────────────────────────────────────────────────────

function TeamRow({
  team,
  teamNumber,
  games,
  opponentGames,
  isWinner,
  hasResult,
  provisional = false,
  selectedPlayerId,
  canSeePrivatePhotos,
}: {
  team: Team | undefined;
  teamNumber: 1 | 2;
  games: number[];
  opponentGames: number[];
  isWinner: boolean;
  hasResult: boolean;
  /** An unconfirmed score: shown, but no winner and no muted loser. */
  provisional?: boolean;
  selectedPlayerId: string | null;
  canSeePrivatePhotos: boolean;
}) {
  const isSel = (p: TeamPlayer | undefined) =>
    selectedPlayerId !== null &&
    p?.player_id !== null &&
    p?.player_id !== undefined &&
    String(p.player_id) === selectedPlayerId;
  const hasSelected = isSel(team?.player_1) || isSel(team?.player_2);
  const muted = hasResult && !isWinner && !provisional;

  return (
    <div
      className={`relative flex items-center gap-3 sm:gap-4 py-2.5 pl-3 pr-1 rounded-xl ${
        hasSelected ? "bg-[#00C8DC]/[0.06]" : ""
      }`}
    >
      {/* winner accent bar */}
      <span
        aria-hidden="true"
        className={`absolute left-0 top-2 bottom-2 w-0.5 rounded-full ${
          isWinner ? "bg-[#00C8DC]" : "bg-transparent"
        }`}
      />

      <div className="flex shrink-0">
        <PlayerAvatar player={team?.player_1} canSeePrivatePhotos={canSeePrivatePhotos} />
        <PlayerAvatar
          player={team?.player_2}
          canSeePrivatePhotos={canSeePrivatePhotos}
          className="-ml-3"
        />
      </div>

      <div
        className={`min-w-0 flex-1 truncate text-sm sm:text-base font-black tracking-tight ${
          muted ? "text-[#687FA3]" : "text-white"
        }`}
      >
        {team ? (
          <>
            <PlayerName player={team.player_1} isSelected={isSel(team.player_1)} />
            <span className={muted ? "text-[#687FA3]/60" : "text-[#687FA3]"}> & </span>
            <PlayerName player={team.player_2} isSelected={isSel(team.player_2)} />
          </>
        ) : (
          <span>TBD</span>
        )}
      </div>

      {hasResult && (
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <span className="w-4 flex justify-center" aria-label={isWinner ? "Winner" : undefined}>
            {isWinner && <Check className="h-4 w-4 text-[#00C8DC]" strokeWidth={3} />}
          </span>
          {games.map((g, i) => {
            // Colour per set: the side that took the set is bright.
            const wonSet = g > (opponentGames[i] ?? 0);
            return (
              <span
                key={`${teamNumber}-${i}`}
                className={`w-6 sm:w-7 text-center text-base sm:text-lg font-black tabular-nums ${
                  wonSet ? (isWinner ? "text-[#00C8DC]" : "text-white") : "text-[#687FA3]/70"
                }`}
              >
                {g}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Card ─────────────────────────────────────────────────────────────────────

export default function MatchCard({
  match,
  highlightPlayerId,
  seasonLabel,
}: MatchCardProps) {
  const canSeePrivatePhotos = useViewerIsMember();
  const team1 = match.teams.find((t) => t.team_number === 1);
  const team2 = match.teams.find((t) => t.team_number === 2);
  const selectedPlayerId =
    highlightPlayerId !== undefined && highlightPlayerId !== null
      ? String(highlightPlayerId)
      : null;

  const isScheduled = match.status === "scheduled" || match.status === ("assigned" as string);
  // A member-posted score waiting for the other team: shown, marked unconfirmed, nothing rated.
  const report = isScheduled ? match.pending_report ?? null : null;
  const unconfirmed = report?.status === "pending";
  const sets = [...(match.sets ?? [])].sort((a, b) => a.set_number - b.set_number);
  // Per-set games; fall back to sets won when no set scores were recorded.
  const team1Games = unconfirmed
    ? report.sets.map((s) => s.team1Games)
    : sets.length > 0 ? sets.map((s) => s.team_1_games) : [team1?.sets_won ?? 0];
  const team2Games = unconfirmed
    ? report.sets.map((s) => s.team2Games)
    : sets.length > 0 ? sets.map((s) => s.team_2_games) : [team2?.sets_won ?? 0];
  const hasResult = !isScheduled && match.status !== "cancelled";
  const winner = hasResult ? match.winner_team : null;

  const seasonBadge = seasonBadgeFromEvent(seasonLabel, match.event_id);
  const statusLabel = report ? (unconfirmed ? "unconfirmed" : "disputed") : match.status;
  const statusPill = report
    ? REPORT_PILL
    : match.status && match.status !== "completed" ? STATUS_PILL[match.status] : null;
  const meta = [formatMatchDate(match.date_local), seasonBadge, match.type].filter(Boolean);

  return (
    <div className="group rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 p-3 sm:p-4 transition-colors duration-300 hover:border-[#00C8DC]/30">
      {/* Header */}
      <div className="flex items-center gap-2 px-1 pb-2 text-[10px] font-black uppercase tracking-widest text-[#687FA3]">
        <span className="truncate">{meta.join(" · ")}</span>
        {statusPill && (
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] ${statusPill}`}
            title={report ? (unconfirmed ? "Score posted by a player; the other team hasn't confirmed it yet." : "The other team disputed the posted score.") : undefined}
          >
            {statusLabel}
          </span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-3 normal-case tracking-normal">
          {isScheduled && (
            <span className="text-xs font-bold text-sky-300">
              {match.time_local ? formatMatchTime(match.time_local) : "TBD"}
            </span>
          )}
          {match.venue && (
            <span className="hidden sm:inline text-[11px] font-semibold text-[#687FA3]/70">
              {match.venue}
            </span>
          )}
          {match.youtube_link && <YoutubeLink href={match.youtube_link} size={14} />}
          <span className="hidden sm:inline font-mono text-[9px] text-[#687FA3]/40 opacity-0 transition-opacity group-hover:opacity-100 select-none">
            #{match.match_id}
          </span>
        </div>
      </div>

      {/* Scoreboard */}
      <div className="divide-y divide-[#687FA3]/10">
        <TeamRow
          team={team1}
          teamNumber={1}
          games={team1Games}
          opponentGames={team2Games}
          isWinner={winner === 1}
          hasResult={hasResult || unconfirmed}
          provisional={unconfirmed}
          selectedPlayerId={selectedPlayerId}
          canSeePrivatePhotos={canSeePrivatePhotos}
        />
        <TeamRow
          team={team2}
          teamNumber={2}
          games={team2Games}
          opponentGames={team1Games}
          isWinner={winner === 2}
          hasResult={hasResult || unconfirmed}
          provisional={unconfirmed}
          selectedPlayerId={selectedPlayerId}
          canSeePrivatePhotos={canSeePrivatePhotos}
        />
      </div>

      {isScheduled && match.venue && (
        <div className="sm:hidden px-1 pt-1 text-[11px] font-semibold text-[#687FA3]/70">
          {match.venue}
        </div>
      )}
    </div>
  );
}
