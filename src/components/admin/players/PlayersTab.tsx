"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, ChevronRight, Plus, Search } from "lucide-react";
import { usePlayerCards, invalidatePlayerCards } from "@/lib/usePlayerCards";
import { replaceParams } from "@/lib/urlParams";
import { Button, Chip, Notice, Segmented, adminFetch, errorMessage, inputCls } from "../ui";
import { NewPlayerSheet, PlayerSheet, type AdminPlayer } from "./PlayerSheet";
import { phoneOf } from "../contact";

type Filter = "all" | "photo" | "unlinked" | "phone";

/**
 * Admin › Players: find anyone (name, nickname, email or phone), see how to reach them,
 * add a new player (name + starting rating), edit the basics. Under "No phone", type WhatsApp
 * numbers straight into the list. Other contact details and preferences are the player's own
 * (Edit profile on their dashboard).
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
  // Numbers added in the "No phone" list: those rows stay put (with a check) until the filter changes.
  const [justAdded, setJustAdded] = useState<Set<number>>(() => new Set());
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
      const missing =
        filter === "photo" ? !p.image_link
        : filter === "unlinked" ? !p.email
        : filter === "phone" ? !p.phone_number || justAdded.has(p.player_id)
        : true;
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
  }, [players, query, filter, justAdded]);

  const phoneAdded = (id: number, phone: { phone_country_code: string | null; phone_number: string | null }) => {
    setJustAdded((prev) => new Set(prev).add(id));
    setPlayers((prev) => prev.map((p) => (p.player_id === id ? { ...p, ...phone } : p)));
  };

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
        onChange={(f) => {
          setFilter(f);
          setJustAdded(new Set());
        }}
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

      {filter === "phone" && !loading && (
        <p className="text-xs text-slate-400">
          Type a number and press Enter. 0917 123 4567 is saved as +63; start with the code for one abroad (+65 8123 4567).
        </p>
      )}

      {loading ? (
        <p className="text-sm text-slate-400">Loading players…</p>
      ) : filter === "phone" ? (
        <ul className="divide-y divide-slate-800/70 overflow-hidden rounded-xl border border-slate-800">
          {shown.map((p) => (
            <QuickPhoneRow
              key={p.player_id}
              player={p}
              matches={cards.get(String(p.player_id))?.matchesCompleted ?? 0}
              onOpen={() => setOpen(String(p.player_id))}
              onSaved={(phone) => phoneAdded(p.player_id, phone)}
            />
          ))}
        </ul>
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


/** A "No phone" row: the player's name and an inline WhatsApp input. */
function QuickPhoneRow({
  player,
  matches,
  onOpen,
  onSaved,
}: {
  player: AdminPlayer;
  matches: number;
  onOpen: () => void;
  onSaved: (phone: { phone_country_code: string | null; phone_number: string | null }) => void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = phoneOf(player.phone_country_code, player.phone_number);

  const save = async () => {
    if (!value.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await adminFetch<{ player: { phone_country_code: string | null; phone_number: string | null } }>(
        `/api/admin/players/${player.player_id}/phone`,
        "PATCH",
        { phone: value.trim() },
      );
      onSaved(res.player);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:px-4">
      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 flex-1 text-left hover:text-[#00C8DC] focus-visible:text-[#00C8DC] focus-visible:outline-none"
      >
        <div className="truncate text-sm text-white">
          {player.name}
          {player.nickname && player.nickname !== player.name && <span className="ml-1.5 text-slate-500">“{player.nickname}”</span>}
        </div>
        <div className="truncate text-[11px] text-slate-500">
          {matches ? `${matches} matches` : "No matches yet"}
          {player.email ? ` · ${player.email}` : ""}
        </div>
      </button>
      {saved ? (
        <span className="inline-flex items-center gap-1.5 font-mono text-sm text-emerald-300">
          <Check className="h-4 w-4" /> {saved}
        </span>
      ) : (
        <div className="flex flex-col gap-1 sm:items-end">
          <div className="flex gap-2">
            <input
              type="tel"
              inputMode="tel"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              onKeyDown={(e) => e.key === "Enter" && void save()}
              placeholder="0917 123 4567"
              aria-label={`WhatsApp number for ${player.name ?? "player"}`}
              className={`${inputCls} min-w-0 flex-1 font-mono sm:w-44 sm:flex-none`}
            />
            <Button variant="primary" busy={busy} disabled={!value.trim()} onClick={() => void save()}>
              Save
            </Button>
          </div>
          {error && <p className="text-xs text-rose-300">{error}</p>}
        </div>
      )}
    </li>
  );
}
