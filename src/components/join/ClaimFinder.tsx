"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, UserCheck } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { authHeader } from "./useMembershipStatus";
import { CARD, GHOST_BTN, INPUT, PRIMARY_BTN } from "./ui";

type Claimable = { player_id: number; name: string; nickname: string | null };

function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .split(/[^a-z0-9ñ]+/i)
    .filter((t) => t.length >= 3);
}

function matchesAll(p: Claimable, q: string): boolean {
  const hay = `${p.name} ${p.nickname ?? ""}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((t) => hay.includes(t));
}

/**
 * Find and claim the profile the organizers already made for you (signed in only: it lists
 * unclaimed profiles by real name). The search starts from the account's name and shows likely
 * matches first. A claim goes to an admin, who links the account.
 */
export default function ClaimFinder({
  user,
  rejected = false,
  onClaimed,
  onNotFound,
}: {
  user: User;
  /** The account's last claim was rejected. */
  rejected?: boolean;
  onClaimed: () => void;
  /** "I can't find my name": go to the new-member form. */
  onNotFound: () => void;
}) {
  const [all, setAll] = useState<Claimable[] | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Claimable | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void supabase.rpc("get_claimable_players").then(({ data }) => {
      if (!cancelled) setAll(((data ?? []) as Claimable[]).map((p) => ({ ...p, player_id: Number(p.player_id) })));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Likely matches from the account's name and email: any 3+ letter word in common.
  const likely = useMemo(() => {
    if (!all) return [];
    const fullName = (user.user_metadata?.full_name as string | undefined) ?? "";
    const local = (user.email ?? "").split("@")[0];
    const mine = new Set([...tokens(fullName), ...tokens(local.replace(/[._\d-]+/g, " "))]);
    if (mine.size === 0) return [];
    return all
      .map((p) => {
        const theirs = tokens(`${p.name} ${p.nickname ?? ""}`);
        return { p, score: theirs.filter((t) => mine.has(t)).length };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((x) => x.p);
  }, [all, user]);

  const q = query.trim();
  const results = useMemo(() => (all && q ? all.filter((p) => matchesAll(p, q)).slice(0, 30) : []), [all, q]);

  async function claim() {
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/players/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({ player_id: selected.player_id }),
      });
      const json = (await res.json()) as { claimed?: boolean; error?: string };
      if (json.claimed) onClaimed();
      else setError(json.error ?? "The claim didn't go through. Try again.");
    } catch {
      setError("Network error. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (selected) {
    return (
      <div className={`${CARD} space-y-4`}>
        <p className="text-sm text-[#8A9BB8]">Is this you?</p>
        <div className="flex items-center gap-3 rounded-xl border border-[#00C8DC]/30 bg-[#00C8DC]/5 px-4 py-3">
          <UserCheck className="h-5 w-5 shrink-0 text-[#00C8DC]" />
          <div className="min-w-0">
            <p className="truncate font-semibold text-white">{selected.name}</p>
            {selected.nickname && <p className="truncate text-xs text-[#8A9BB8]">{selected.nickname}</p>}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-[#8A9BB8]">
          An organizer checks it and links this profile to <span className="text-white">{user.email}</span>.
          Your matches, rating and stats all stay.
        </p>
        {error && (
          <p className="rounded-lg border border-red-400/20 bg-red-400/10 px-3 py-2 text-sm text-red-300">{error}</p>
        )}
        <button type="button" onClick={() => void claim()} disabled={submitting} className={PRIMARY_BTN}>
          {submitting ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#0E1523] border-t-transparent" />
          ) : (
            "Yes, this is me"
          )}
        </button>
        <button type="button" onClick={() => setSelected(null)} className={GHOST_BTN}>
          No, pick another
        </button>
      </div>
    );
  }

  const list = q ? results : likely;

  return (
    <div className={`${CARD} space-y-4`}>
      {rejected && (
        <p className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-sm leading-relaxed text-amber-200">
          Your last claim wasn&apos;t approved. Check that you picked your own name, or message the league.
        </p>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687FA3]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your name"
          aria-label="Search your name"
          autoComplete="off"
          className={`${INPUT} pl-10`}
        />
      </div>

      {all === null ? (
        <div className="flex justify-center py-6">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#00C8DC] border-t-transparent" />
        </div>
      ) : (
        <>
          {!q && likely.length > 0 && <p className="text-xs font-semibold text-[#8A9BB8]">Is one of these you?</p>}
          {q && results.length === 0 && (
            <p className="text-sm text-[#8A9BB8]">No unclaimed profile matches “{q}”. Try your first or last name.</p>
          )}
          {list.length > 0 && (
            <ul className="max-h-80 overflow-y-auto rounded-xl border border-[#687FA3]/20">
              {list.map((p) => (
                <li key={p.player_id} className="border-b border-white/5 last:border-b-0">
                  <button
                    type="button"
                    onClick={() => setSelected(p)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/5 cursor-pointer"
                  >
                    <span className="min-w-0 truncate text-sm font-semibold text-white">{p.name}</span>
                    {p.nickname && <span className="shrink-0 text-xs text-[#8A9BB8]">{p.nickname}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <div className="border-t border-white/10 pt-4 text-sm leading-relaxed text-[#8A9BB8]">
        Can&apos;t find your name?{" "}
        <button type="button" onClick={onNotFound} className="font-semibold text-[#00C8DC] hover:underline cursor-pointer">
          Apply as a new member
        </button>
        . If you have played before, the organizers will spot it and link your old profile.
      </div>
    </div>
  );
}
