"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronRight, ExternalLink, Plus, Search } from "lucide-react";
import { usePlayerCards, invalidatePlayerCards } from "@/lib/usePlayerCards";
import { replaceParams } from "@/lib/urlParams";
import { Button, Chip, Field, MoreOptions, Notice, Sheet, adminFetch, errorMessage, inputCls } from "../ui";

type AdminPlayer = {
  player_id: number;
  name: string | null;
  nickname: string | null;
  email: string | null;
  image_link: string | null;
  initial_rating: number | null;
  created_at: string | null;
};

/** Most new players start here; the league median is ~3.2. */
const DEFAULT_RATING = "3.00";

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

/**
 * Admin › Players: find anyone, add a new player (name + starting rating), edit the basics.
 * Contact details and preferences are the player's own (Edit profile on their dashboard).
 */
export function PlayersTab() {
  const searchParams = useSearchParams();
  const openId = searchParams.get("player");
  const setOpen = (id: string | null) => replaceParams(searchParams, { player: id });

  const [players, setPlayers] = useState<AdminPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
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
    const list = q
      ? players.filter((p) => `${p.name ?? ""} ${p.nickname ?? ""} ${p.email ?? ""}`.toLowerCase().includes(q))
      : players;
    // Newest additions first, so a player you just created is at the top.
    return list.slice().sort((a, b) => b.player_id - a.player_id);
  }, [players, query]);

  const unlinked = players.filter((p) => !p.email).length;
  const editing = openId && openId !== "new" ? players.find((p) => String(p.player_id) === openId) ?? null : null;

  const saved = async (message: string) => {
    setFlash(message);
    invalidatePlayerCards();
    setOpen(null);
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

      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find by name, nickname or email…"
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
                      {p.email ? ` · ${p.email}` : ""}
                    </div>
                  </div>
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

      {openId === "new" && <PlayerSheet player={null} onClose={() => setOpen(null)} onSaved={saved} />}
      {editing && (
        <PlayerSheet
          player={editing}
          matches={cards.get(String(editing.player_id))?.matchesCompleted ?? 0}
          onClose={() => setOpen(null)}
          onSaved={saved}
        />
      )}
    </div>
  );
}

function PlayerSheet({
  player,
  matches = 0,
  onClose,
  onSaved,
}: {
  player: AdminPlayer | null;
  matches?: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const isNew = !player;
  const [name, setName] = useState(player?.name ?? "");
  const [nickname, setNickname] = useState(player?.nickname ?? "");
  const [nicknameTouched, setNicknameTouched] = useState(!isNew);
  const [rating, setRating] = useState(
    player?.initial_rating != null ? String(player.initial_rating) : isNew ? DEFAULT_RATING : "",
  );
  const [photo, setPhoto] = useState(player?.image_link ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveNickname = nicknameTouched ? nickname : firstName(name);
  const ratingNum = Number(rating);
  const ratingValid = rating.trim() !== "" && Number.isFinite(ratingNum) && ratingNum >= 0 && ratingNum <= 10;
  const ratingChanged = !isNew && String(player?.initial_rating ?? "") !== rating.trim();

  const blocker = !name.trim()
    ? "Enter a name."
    : !effectiveNickname.trim()
      ? "Enter a nickname."
      : !ratingValid
        ? "Enter a starting rating between 0 and 10."
        : null;

  const save = async () => {
    if (blocker) return;
    setBusy(true);
    setError(null);
    const body = {
      name: name.trim(),
      nickname: effectiveNickname.trim(),
      imageLink: photo.trim() || null,
      initialRating: ratingNum,
    };
    try {
      if (isNew) {
        await adminFetch("/api/admin/players/create", "POST", body);
        onSaved(`${body.name} added.`);
      } else {
        await adminFetch(`/api/admin/players/${player.player_id}/update`, "PATCH", body);
        onSaved(`${body.name} saved.`);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? "New player" : player.name ?? "Player"}
      subtitle={isNew ? "A name and a starting rating are all that's needed." : `Player #${player.player_id}`}
      footer={
        <>
          {blocker && <span className="mr-auto text-xs text-slate-500">{blocker}</span>}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" busy={busy} disabled={!!blocker} onClick={() => void save()}>
            {isNew ? "Add player" : "Save"}
          </Button>
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}

      <Field label="Full name">
        <input autoFocus={isNew} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
      </Field>

      <Field label="Nickname" hint={isNew && !nicknameTouched ? "Defaults to the first name." : "Shown to visitors instead of the name."}>
        <input
          value={effectiveNickname}
          onChange={(e) => {
            setNicknameTouched(true);
            setNickname(e.target.value);
          }}
          className={inputCls}
        />
      </Field>

      <Field
        label="Starting rating"
        hint={
          isNew
            ? "Most players start around 3. The league median is about 3.2."
            : matches > 0
              ? `Their current rating comes from ${matches} matches. Changing this only moves the first point of their history.`
              : "No matches yet, so this is also their current rating."
        }
      >
        <input
          inputMode="decimal"
          value={rating}
          onChange={(e) => setRating(e.target.value)}
          className={`${inputCls} font-mono sm:w-40`}
        />
      </Field>
      {ratingChanged && matches > 0 && (
        <Notice tone="warning">This rewrites the player&apos;s starting point in the rating history.</Notice>
      )}

      <MoreOptions label="Photo" summary={photo ? "set" : "none"} defaultOpen={!!photo && !isNew}>
        <Field label="Photo URL" optional hint="Players can upload their own photo from their dashboard.">
          <input type="url" value={photo} onChange={(e) => setPhoto(e.target.value)} className={inputCls} />
        </Field>
      </MoreOptions>

      {!isNew && (
        <div className="space-y-2 rounded-xl border border-slate-800 p-3 text-xs text-slate-400">
          <p>
            Account:{" "}
            {player.email ? (
              <span className="text-slate-200">{player.email}</span>
            ) : (
              <>not linked yet. The player links it by claiming this profile on /join.</>
            )}
          </p>
          <Link
            href={`/players/${player.player_id}`}
            target="_blank"
            className="inline-flex items-center gap-1 hover:text-[#00C8DC]"
          >
            Public profile <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      )}
    </Sheet>
  );
}
