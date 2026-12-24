"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquarePlus, Pencil, Star } from "lucide-react";
import { Modal } from "@/components/Modal";
import { CourtsSignIn, Stars, courtsApi } from "@/components/courts/community";
import { PlayerAvatar, playerLabel } from "@/app/events/PlayerFaces";
import { REVIEW_LIMITS, ratingBuckets, summarize, type VenueReview } from "@/lib/courts/community";
import { useAuthUser } from "@/lib/useAuthUser";
import { usePlayers } from "@/lib/usePlayers";
import type { Player } from "@/lib/types";

const TOP = 4;
const sectionTitle = "text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]";

type OwnReview = VenueReview & { hidden: boolean };

function timeAgo(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return "today";
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-PH", { month: "short", year: "numeric" });
}

/** Star ratings and comments from signed-in players. Live at once; admins can hide them. */
export default function VenueReviews({
  venueId,
  venueName,
  reviews: initial,
}: {
  venueId: string;
  venueName: string;
  reviews: VenueReview[];
}) {
  const router = useRouter();
  const { user } = useAuthUser();
  const [own, setOwn] = useState<OwnReview | null>(null);
  const [member, setMember] = useState(false);
  const [nickname, setNickname] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const { players } = usePlayers({ enabled: initial.some((r) => r.player_id != null) });
  const playersById = useMemo(() => new Map<string, Player>(players.map((p) => [String(p.player_id), p])), [players]);

  // The viewer's own review (also tells us if they're a member).
  useEffect(() => {
    if (!user) return;
    let active = true;
    void courtsApi<{ review: OwnReview | null; member: boolean; nickname: string | null }>(`/api/courts/${venueId}/reviews`, "GET").then((r) => {
      if (!active || !r.ok) return;
      setOwn(r.data.review);
      setMember(r.data.member);
      setNickname(r.data.nickname);
    });
    return () => {
      active = false;
    };
  }, [user, venueId]);

  // Show the viewer's latest version straight away, ahead of the cached server list.
  const reviews = useMemo(() => {
    const rest = initial.filter((r) => !own || r.id !== own.id);
    return own && !own.hidden ? [own, ...rest] : rest;
  }, [initial, own]);
  const summary = summarize(reviews);
  const buckets = ratingBuckets(reviews);
  const visible = showAll ? reviews : reviews.slice(0, TOP);

  return (
    <section id="reviews" className="scroll-mt-24 space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={sectionTitle}>Player reviews</h2>
        <button type="button" onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00C8DC] transition-colors hover:text-white">
          {own ? <><Pencil size={13} /> Edit your review</> : <><MessageSquarePlus size={13} /> Write a review</>}
        </button>
      </div>

      {summary ? (
        <div className="flex flex-col gap-4 rounded-2xl border border-[#687FA3]/15 bg-[#121b2c] p-4 sm:flex-row sm:items-center sm:gap-6">
          <div className="text-center sm:w-32 sm:shrink-0">
            <div className="text-4xl font-black tabular-nums text-white">{summary.average.toFixed(1)}</div>
            <Stars value={summary.average} className="mt-1" />
            <div className="mt-1 text-xs text-[#687FA3]">{summary.count} review{summary.count === 1 ? "" : "s"}</div>
          </div>
          <ul className="flex-1 space-y-1" aria-label="Rating breakdown">
            {buckets.map((n, i) => (
              <li key={i} className="flex items-center gap-2 text-xs text-[#8A9BBA]">
                <span className="w-6 tabular-nums">{5 - i}<Star size={10} className="ml-0.5 inline text-amber-300" fill="currentColor" strokeWidth={0} /></span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#0E1523]">
                  <span className="block h-full rounded-full bg-amber-300/80" style={{ width: `${(n / summary.count) * 100}%` }} />
                </span>
                <span className="w-5 text-right tabular-nums">{n}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)}
          className="w-full rounded-2xl border border-dashed border-[#687FA3]/25 p-5 text-left transition-colors hover:border-[#00C8DC]/40">
          <Stars value={0} size={18} />
          <p className="mt-2 text-sm font-bold text-white">Played here? Be the first to rate it.</p>
          <p className="text-xs text-[#8A9BBA]">Courts, lighting, booking, parking, vibe: whatever helps the next player.</p>
        </button>
      )}

      {own?.hidden && (
        <p className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs text-amber-200">
          Your review is hidden by a moderator. Editing it won&apos;t make it visible again.
        </p>
      )}

      {visible.length > 0 && (
        <ul className="space-y-2">
          {visible.map((r) => {
            const p = r.player_id != null ? playersById.get(String(r.player_id)) : undefined;
            const name = p ? playerLabel(p) : r.author_name;
            return (
              <li key={r.id} className="rounded-2xl border border-[#687FA3]/10 bg-[#162032]/60 p-3.5">
                <div className="flex items-center gap-2.5">
                  <PlayerAvatar player={p ?? { nickname: r.author_name }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">
                      {name}
                      {r.player_id != null && <span className="ml-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#00C8DC]">League</span>}
                      {own?.id === r.id && <span className="ml-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#687FA3]">You</span>}
                    </p>
                    <p className="flex items-center gap-2 text-[11px] text-[#687FA3]">
                      <Stars value={r.rating} size={11} /> {timeAgo(r.updated_at)}
                    </p>
                  </div>
                </div>
                {r.body && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[#C8D3E6]">{r.body}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {reviews.length > TOP && (
        <button type="button" onClick={() => setShowAll((s) => !s)} className="text-xs font-bold text-[#00C8DC] hover:text-white">
          {showAll ? "Show fewer" : `Show all ${reviews.length}`}
        </button>
      )}

      <Modal isOpen={open} onClose={() => setOpen(false)} title={own ? "Edit your review" : `Rate ${venueName}`} maxWidth="md">
        {open &&
          (user ? (
            <ReviewForm
              venueId={venueId}
              own={own}
              member={member}
              defaultName={nickname ?? (user.user_metadata?.full_name as string | undefined)?.split(" ")[0] ?? ""}
              onSaved={(r) => {
                setOwn(r);
                setOpen(false);
                router.refresh();
              }}
              onDeleted={() => {
                setOwn(null);
                setOpen(false);
                router.refresh();
              }}
            />
          ) : (
            <CourtsSignIn redirectTo={`/courts/${venueId}`} reason="Sign in to rate this club." />
          ))}
      </Modal>
    </section>
  );
}

function ReviewForm({
  venueId,
  own,
  member,
  defaultName,
  onSaved,
  onDeleted,
}: {
  venueId: string;
  own: OwnReview | null;
  member: boolean;
  defaultName: string;
  onSaved: (r: OwnReview) => void;
  onDeleted: () => void;
}) {
  const [rating, setRating] = useState(own?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState(own?.body ?? "");
  const [name, setName] = useState(own && !member ? own.author_name : defaultName);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const labels = ["", "Poor", "Fair", "Good", "Great", "Excellent"];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!rating) {
      setErrors({ rating: "Pick 1 to 5 stars." });
      return;
    }
    setBusy(true);
    setMsg(null);
    const r = await courtsApi<{ review: OwnReview }>(`/api/courts/${venueId}/reviews`, "POST", {
      rating, body, author_name: member ? undefined : name,
    });
    setBusy(false);
    if (r.ok) onSaved(r.data.review);
    else {
      setErrors(r.errors);
      setMsg(r.error);
    }
  }
  async function remove() {
    if (!window.confirm("Delete your review?")) return;
    setBusy(true);
    const r = await courtsApi(`/api/courts/${venueId}/reviews`, "DELETE");
    setBusy(false);
    if (r.ok) onDeleted();
    else setMsg(r.error);
  }

  const inputCls =
    "w-full rounded-lg border border-[#22304a] bg-[#0B111C] px-3 py-2 text-sm text-white placeholder:text-[#4A5A78] focus:border-[#00C8DC]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40";
  const labelCls = "mb-1 block text-[10px] font-bold uppercase tracking-[0.15em] text-[#8A9BBA]";

  return (
    <form onSubmit={submit} className="space-y-4">
      <fieldset>
        <legend className={labelCls}>Your rating</legend>
        <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" onClick={() => setRating(i)} onMouseEnter={() => setHover(i)}
              aria-label={`${i} star${i === 1 ? "" : "s"}`} aria-pressed={rating === i}
              className="rounded p-0.5 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60">
              <Star size={30} strokeWidth={0} fill="currentColor" className={(hover || rating) >= i ? "text-amber-300" : "text-[#2A3A57]"} />
            </button>
          ))}
          <span className="ml-2 text-sm text-[#8A9BBA]">{labels[hover || rating]}</span>
        </div>
        {errors.rating && <p className="mt-1 text-xs text-red-300">{errors.rating}</p>}
      </fieldset>

      <div>
        <label htmlFor="review-body" className={labelCls}>
          Comment <span className="normal-case tracking-normal text-[#687FA3]">(optional)</span>
        </label>
        <textarea id="review-body" rows={4} maxLength={REVIEW_LIMITS.body} value={body} onChange={(e) => setBody(e.target.value)}
          placeholder="Court surface, lighting, booking, parking, showers…" className={inputCls} />
        <p className="mt-1 text-right text-[11px] text-[#687FA3]">{body.length}/{REVIEW_LIMITS.body}</p>
        {errors.body && <p className="text-xs text-red-300">{errors.body}</p>}
      </div>

      {member ? (
        <p className="text-xs text-[#687FA3]">You&apos;ll appear as a league player (your nickname to visitors).</p>
      ) : (
        <div>
          <label htmlFor="review-name" className={labelCls}>Display name</label>
          <input id="review-name" value={name} maxLength={REVIEW_LIMITS.name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          <p className="mt-1 text-[11px] text-[#687FA3]">Shown publicly with your review.</p>
          {errors.author_name && <p className="text-xs text-red-300">{errors.author_name}</p>}
        </div>
      )}

      {msg && <p role="alert" className="text-sm text-red-300">{msg}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy}
          className="rounded-full bg-[#00C8DC] px-5 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#0E1523] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60">
          {busy ? "Saving…" : own ? "Update review" : "Post review"}
        </button>
        {own && (
          <button type="button" onClick={() => void remove()} disabled={busy}
            className="text-xs font-bold uppercase tracking-[0.15em] text-[#8A9BBA] hover:text-red-300 disabled:cursor-not-allowed">
            Delete
          </button>
        )}
      </div>
    </form>
  );
}
