"use client";

import { AddMatchButton } from "@/components/matches/AddMatchButton";
import { useRef, useState } from "react";
import Link from "next/link";
import { Camera, ChevronRight, Loader2, Pencil, Share2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Player } from "@/lib/types";
import type { DashboardStats } from "@/lib/useDashboardStats";
import type { PlayerCardStats } from "@/lib/usePlayerCards";

type Props = {
  player: Player;
  rating: number | null;
  stats: Pick<DashboardStats, "totalMatches" | "wins" | "losses" | "winRate" | "peakRating" | "currentStreak">;
  card: PlayerCardStats | undefined;
  loading: boolean;
  onShare: () => void;
  onEditProfile: () => void;
  onRequestReassessment: () => void;
};

function initialsOf(name: string | null | undefined): string {
  return (
    (name ?? "")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "?"
  );
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-0.5 py-4 px-1">
      <span className={`text-2xl sm:text-3xl font-black tracking-tighter tabular-nums ${highlight ? "text-[#00C8DC]" : "text-white"}`}>
        {value}
      </span>
      <span className="text-[9px] font-black uppercase tracking-[0.2em] text-[#687FA3]">{label}</span>
    </div>
  );
}

function FormDots({ form }: { form: string }) {
  if (!form) return null;
  const dots = form.split("").reverse(); // oldest → newest
  return (
    <span className="inline-flex items-center gap-1" aria-label={`Last ${dots.length} results, oldest first: ${dots.join(" ")}`}>
      {dots.map((r, i) => (
        <span
          key={i}
          className={`h-2 w-2 rounded-full ${r === "W" ? "bg-[#00C8DC]" : r === "L" ? "bg-red-400/80" : "bg-slate-600"}`}
        />
      ))}
    </span>
  );
}

/** The member's own card: photo (tap to change), name, rating, form and headline stats. */
export default function DashboardHero({
  player,
  rating,
  stats,
  card,
  loading,
  onShare,
  onEditProfile,
  onRequestReassessment,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [localPhoto, setLocalPhoto] = useState<string | null>(null);

  async function uploadAvatar(file: File) {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/players/avatar", {
        method: "POST",
        headers: { Authorization: `Bearer ${data.session.access_token}` },
        body: form,
      });
      const json = (await res.json()) as { imageUrl?: string };
      if (json.imageUrl) setLocalPhoto(json.imageUrl);
    } catch (err) {
      console.error("[avatar] upload failed", err);
    } finally {
      setUploading(false);
    }
  }

  const photo = localPhoto ?? (player.image_link && player.image_link !== "null" ? player.image_link : null);
  const delta = card?.rating30dDelta ?? null;
  const streak = stats.currentStreak;
  const showNickname = !!player.nickname && player.nickname.trim() !== (player.name ?? "").trim();
  const dash = (v: string) => (loading ? "…" : v);

  return (
    <div className="relative bg-[#162032] border-y sm:border border-[#687FA3]/10 sm:rounded-3xl overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-[#00C8DC]/10 blur-3xl" />

      <div className="relative px-5 sm:px-6 pt-6 pb-5 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void uploadAvatar(file);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="group relative h-20 w-20 shrink-0 rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
          aria-label="Change your photo"
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="h-20 w-20 rounded-full border-2 border-[#00C8DC]/40 object-cover shadow-lg" />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-full border border-[#687FA3]/20 bg-[#1a2540] text-2xl font-black text-[#687FA3]">
              {initialsOf(player.name)}
            </span>
          )}
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            {uploading ? <Loader2 className="h-6 w-6 animate-spin text-white" /> : <Camera className="h-6 w-6 text-white" />}
          </span>
        </button>

        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#687FA3] mb-1">My padel</p>
          <h1 className="truncate text-2xl sm:text-3xl font-black italic uppercase tracking-tighter leading-none text-white">
            {player.name}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#687FA3]">
            {showNickname && <span>&ldquo;{player.nickname}&rdquo;</span>}
            {card?.form && <FormDots form={card.form} />}
            {streak && streak.count >= 3 && (
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-widest ${
                  streak.type === "W" ? "border-[#00C8DC]/30 bg-[#00C8DC]/10 text-[#00C8DC]" : "border-red-400/30 bg-red-400/10 text-red-300"
                }`}
              >
                {streak.count} {streak.type === "W" ? "wins" : "losses"} in a row
              </span>
            )}
          </div>
        </div>

        <div className="shrink-0 flex sm:flex-col items-baseline sm:items-end gap-2">
          {loading ? (
            <div className="h-9 w-24 rounded-lg bg-[#1a2540] animate-pulse" />
          ) : (
            <p className="text-4xl font-black tracking-tighter leading-none tabular-nums text-[#00C8DC]">
              {rating != null ? rating.toFixed(2) : "—"}
            </p>
          )}
          <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#687FA3]">
            Rating
            {delta != null && delta !== 0 && (
              <span className={`ml-1.5 tabular-nums ${delta > 0 ? "text-emerald-400" : "text-red-400"}`}>
                {delta > 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(2)} · 30d
              </span>
            )}
          </p>
        </div>
      </div>

      {!player.is_profile_complete && (
        <div className="relative mx-5 sm:mx-6 mb-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3">
          <p className="text-sm font-bold text-amber-300">Pending verification</p>
          <p className="mt-0.5 text-xs text-amber-200/60">An admin will approve your account. Nothing to do on your end.</p>
        </div>
      )}

      <div className="relative border-t border-[#687FA3]/10 grid grid-cols-4 divide-x divide-[#687FA3]/10">
        <Stat label="Matches" value={dash(String(stats.totalMatches))} />
        <Stat label="W–L" value={dash(`${stats.wins}–${stats.losses}`)} />
        <Stat label="Win %" value={dash(`${stats.winRate}%`)} highlight />
        <Stat label="Peak" value={dash(stats.peakRating != null ? stats.peakRating.toFixed(2) : "—")} />
      </div>

      <div className="relative border-t border-[#687FA3]/10 px-5 sm:px-6 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <AddMatchButton variant="hero" />
        <button
          type="button"
          onClick={onShare}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#00C8DC]/40 px-3.5 py-1.5 text-[11px] font-black uppercase tracking-widest text-[#00C8DC] hover:bg-[#00C8DC]/10 transition-colors"
        >
          <Share2 size={12} /> Share my card
        </button>
        <button
          type="button"
          onClick={onEditProfile}
          className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-[#687FA3] hover:text-[#00C8DC] transition-colors"
        >
          <Pencil size={11} /> Edit profile
        </button>
        <button
          type="button"
          onClick={onRequestReassessment}
          className="text-[11px] font-black uppercase tracking-widest text-[#687FA3] hover:text-[#00C8DC] transition-colors"
        >
          Request reassessment
        </button>
        <Link
          href={`/players/${encodeURIComponent(String(player.player_id))}`}
          className="ml-auto inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-widest text-[#687FA3] hover:text-[#00C8DC] transition-colors"
        >
          Public profile <ChevronRight size={12} />
        </Link>
      </div>
    </div>
  );
}
