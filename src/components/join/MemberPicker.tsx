"use client";

import { useEffect, useId, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { MIN_REFERRERS, MIN_SEARCH_CHARS } from "@/lib/membership/apply";
import { hitLabel, searchLeaguePlayers, type LeaguePlayerHit } from "@/lib/membership/search";
import { INPUT } from "./ui";

export type PickedMember = Pick<LeaguePlayerHit, "player_id" | "nickname" | "short_name">;

/**
 * Pick the league members the applicant has played with. Search matches real names and
 * nicknames; results and chips show only "nickname · First L.". Only members with an account
 * are offered, since they rate the applicant on /assess.
 */
export default function MemberPicker({
  picked,
  onChange,
  excludeIds = [],
}: {
  picked: PickedMember[];
  onChange: (next: PickedMember[]) => void;
  excludeIds?: number[];
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ q: string; hits: LeaguePlayerHit[] } | null>(null);
  const q = query.trim();
  const searching = q.length >= MIN_SEARCH_CHARS && results?.q !== q;

  useEffect(() => {
    if (q.length < MIN_SEARCH_CHARS) return;
    let cancelled = false;
    const t = setTimeout(() => {
      void searchLeaguePlayers(q).then((hits) => {
        if (!cancelled) setResults({ q, hits });
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const pickedIds = new Set(picked.map((p) => p.player_id));
  const hidden = new Set(excludeIds);
  const hits =
    q.length >= MIN_SEARCH_CHARS && results?.q === q
      ? results.hits.filter((h) => h.has_account && !pickedIds.has(h.player_id) && !hidden.has(h.player_id))
      : [];

  function add(hit: LeaguePlayerHit) {
    onChange([...picked, { player_id: hit.player_id, nickname: hit.nickname, short_name: hit.short_name }]);
    setQuery("");
  }

  const left = Math.max(0, MIN_REFERRERS - picked.length);

  return (
    <div className="space-y-3">
      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Members you picked">
          {picked.map((p) => (
            <li
              key={p.player_id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#00C8DC]/30 bg-[#00C8DC]/10 py-1.5 pl-3 pr-1.5 text-sm text-white"
            >
              <Check className="h-3.5 w-3.5 text-[#00C8DC]" aria-hidden />
              {hitLabel(p)}
              <button
                type="button"
                onClick={() => onChange(picked.filter((x) => x.player_id !== p.player_id))}
                aria-label={`Remove ${p.nickname}`}
                className="ml-0.5 flex h-7 w-7 items-center justify-center rounded-full text-[#8A9BB8] transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#687FA3]" />
        <input
          id={id}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (hits[0]) add(hits[0]);
            }
          }}
          placeholder={picked.length === 0 ? "Search a name or nickname" : "Add another member"}
          aria-label="Search league members"
          autoComplete="off"
          className={`${INPUT} pl-10`}
        />
      </div>

      {q.length > 0 && q.length < MIN_SEARCH_CHARS && (
        <p className="text-xs text-[#8A9BB8]">Keep typing…</p>
      )}
      {searching && <p className="text-xs text-[#8A9BB8]">Searching…</p>}
      {!searching && q.length >= MIN_SEARCH_CHARS && hits.length === 0 && (
        <p className="text-xs leading-relaxed text-[#8A9BB8]">
          No member found for “{q}”. Try their first name, last name or nickname. Only members with an
          account on this site can rate you.
        </p>
      )}
      {hits.length > 0 && (
        <ul className="overflow-hidden rounded-xl border border-[#687FA3]/20 bg-[#0E1523]">
          {hits.map((hit) => (
            <li key={hit.player_id} className="border-b border-white/5 last:border-b-0">
              <button
                type="button"
                onClick={() => add(hit)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-white/5 cursor-pointer"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-white">{hit.nickname}</span>
                  {hit.short_name && hit.short_name !== hit.nickname && (
                    <span className="block truncate text-xs text-[#8A9BB8]">{hit.short_name}</span>
                  )}
                </span>
                <span className="shrink-0 text-xs font-semibold text-[#00C8DC]">Add</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className={`text-xs font-semibold ${left === 0 ? "text-emerald-300" : "text-[#8A9BB8]"}`}>
        {left === 0
          ? `✓ ${picked.length} picked. Add more if you like: more raters means a fairer rating.`
          : `${picked.length} of ${MIN_REFERRERS} picked`}
      </p>
    </div>
  );
}
