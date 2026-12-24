"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Plus, Search } from "lucide-react";
import { usePlayerCards, invalidatePlayerCards } from "@/lib/usePlayerCards";
import { replaceParams } from "@/lib/urlParams";
import { Button, Chip, Notice, Segmented, adminFetch, errorMessage, inputCls } from "../ui";
import { NewPlayerSheet, PlayerSheet, type AdminPlayer } from "./PlayerSheet";
import { phoneOf } from "../contact";

type Filter = "all" | "photo" | "unlinked" | "phone";

/**
 * Admin › Players: find anyone (name, nickname, email or phone), see how to reach them,
 * add a new player (name + starting rating), edit the basics.
 * Contact details and preferences are the player's own to edit (Edit profile on their dashboard).
 */
export function PlayersTab() {
  const searchParams = useSearchParams();
  const openId = searchParams.get("player");
  const setOpen = (id: string | null) => replaceParams(searchParams, { player: id });

  const [players, setPlayers] = useState<AdminPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [flash, setFlash] = useState<string | null>(null);
  const { cards } = usePlayerCards();

  const reload = useCallback(async () => {
    try {
      const res = await adminFetch<{ players: AdminPlayer[] }>("/api/admin/players");
      setPlayers(res.players);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    const list = players.filter((p) => {
      const missing = filter === "photo" ? !p.image_link : filter === "unlinked" ? !p.email : filter === "phone" ? !p.phone_number : true;
      if (!missing) return false;
      if (!q) return true;
      if (`${p.name ?? ""} ${p.nickname ?? ""} ${p.email ?? ""}`.toLowerCase().includes(q)) return true;
      // Phone search ignores spaces and a leading 0 / country code: "0917 123" finds "+63 917123…".
      const digits = `${p.phone_number ?? ""}`.replace(/\D/g, "");
      const needle = qDigits.replace(/^(63|0)/, "");
      return needle.length >= 3 && digits.includes(needle);
    });
    // Newest additions first, so a player you just created is at the top.
    return list.slice().sort((a, b) => b.player_id - a.player_id);
  }, [players, query, filter]);

  const unlinked = players.filter((p) => !p.email).length;
  const noPhoto = players.filter((p) => !p.image_link).length;
  const noPhone = players.filter((p) => !p.phone_number).length;
  const editing = openId && openId !== "new" ? players.find((p) => String(p.player_id) === openId) ?? null : null;

  const saved = async (message: string, close = true) => {
    setFlash(message);
    invalidatePlayerCards();
    if (close) setOpen(null);
    await reload();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Players</h2>
          <p className="text-xs text-slate-400">
            {players.length} players · {unlinked} not linked to an account yet
          </p>
        </div>
        <Button variant="primary" onClick={() => setOpen("new")}>
          <Plus className="h-4 w-4" /> New player
        </Button>
      </div>

      {flash && <Notice tone="success">{flash}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      <Segmented
        ariaLabel="Show players"
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: `All ${players.length}` },
          { value: "photo", label: `No photo ${noPhoto}` },
          { value: "unlinked", label: `Not linked ${unlinked}` },
          { value: "phone", label: `No phone ${noPhone}` },
        ]}
      />

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find by name, nickname, email or phone…"
          className={`${inputCls} pl-8`}
        />
      </div>

      {loading ? (
        <p className="text-sm text-slate-400">Loading players…</p>
      ) : (
        <ul className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800">
          {shown.map((p) => {
            const card = cards.get(String(p.player_id));
            const rating = card?.latestRating ?? p.initial_rating;
            return (
              <li key={p.player_id}>
                <button
                  type="button"
                  onClick={() => setOpen(String(p.player_id))}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-800/40 focus-visible:bg-slate-800/40 focus-visible:outline-none sm:px-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm text-white">
                      {p.name}
                      {p.nickname && p.nickname !== p.name && (
                        <span className="ml-1.5 text-slate-500">“{p.nickname}”</span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {card?.matchesCompleted ? `${card.matchesCompleted} matches` : "No matches yet"}
                      {phoneOf(p.phone_country_code, p.phone_number) ? ` · ${phoneOf(p.phone_country_code, p.phone_number)}` : ""}
                      {p.email ? ` · ${p.email}` : ""}
                    </div>
                  </div>
                  {!p.image_link && <Chip tone="amber">no photo</Chip>}
                  {!p.email && <Chip>unlinked</Chip>}
                  <span className="w-12 shrink-0 text-right font-mono text-sm text-[#00C8DC]">
                    {rating != null ? Number(rating).toFixed(2) : "—"}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {openId === "new" && (
        <NewPlayerSheet
          onClose={() => setOpen(null)}
          onCreated={async (player) => {
            await saved(`${player.name} added. Add a photo next, or close.`, false);
            setOpen(String(player.player_id));
          }}
        />
      )}
      {editing && (
        <PlayerSheet
          key={editing.player_id}
          player={editing}
          matches={cards.get(String(editing.player_id))?.matchesCompleted ?? 0}
          onClose={() => setOpen(null)}
          onSaved={(message) => saved(message, false)}
        />
      )}
    </div>
  );
}

