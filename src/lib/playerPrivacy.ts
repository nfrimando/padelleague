// ─── Privacy rule ─────────────────────────────────────────────────────────────
// Only signed-in members (auth email linked to a `players` row) and admins see
// players' real names, photos and contact details. Everyone else sees the
// nickname and initials.
//
// The browser may only SELECT the columns in PUBLIC_PLAYER_COLUMNS from
// `players` (enforced by DB column grants). Identity details come from the
// `get_player_directory` RPC, which returns rows only to members. Run every
// player object through `applyPlayerIdentity` (directory from
// `usePlayerDirectory` / `loadPlayerDirectory` in src/lib/usePlayerDirectory.ts)
// before rendering.

/** Columns the browser (anon + authenticated) may select from `players`. */
export const PUBLIC_PLAYER_COLUMNS =
  "player_id,nickname,initial_rating,is_ladder_opt_in,is_duel_roulette_opt_in,is_profile_complete,is_public,created_at,updated_at";

/** For PostgREST embeds, e.g. `player_1:player_1_id(${PUBLIC_PLAYER_EMBED})`. */
export const PUBLIC_PLAYER_EMBED = "player_id,nickname";

export type PlayerIdentity = {
  player_id: number;
  name: string | null;
  nickname: string | null;
  image_link: string | null;
  country: string | null;
  preferred_side: "left" | "right" | "both" | null;
  phone_country_code: string | null;
  phone_number: string | null;
};

export type PlayerDirectory = Map<string, PlayerIdentity>;

export const EMPTY_DIRECTORY: PlayerDirectory = new Map();

// ─── Applying identity ────────────────────────────────────────────────────────

type PlayerLike = {
  player_id?: number | string | null;
  name?: string | null;
  nickname?: string | null;
  image_link?: string | null;
};

/**
 * Returns the player with identity fields filled for members, or masked
 * (name = nickname, no photo/contact details) for everyone else.
 */
export function applyPlayerIdentity<T extends PlayerLike>(
  player: T,
  directory: PlayerDirectory,
): T & { name: string } {
  const entry =
    player.player_id != null ? directory.get(String(player.player_id)) : undefined;
  if (entry) {
    return {
      ...player,
      name: entry.name ?? entry.nickname ?? player.nickname ?? "Player",
      nickname: player.nickname ?? entry.nickname ?? null,
      image_link: entry.image_link,
      country: entry.country,
      preferred_side: entry.preferred_side,
      phone_country_code: entry.phone_country_code,
      phone_number: entry.phone_number,
    };
  }
  const nickname = player.nickname?.trim() || null;
  return {
    ...player,
    name: nickname ?? "Player",
    image_link: null,
    country: null,
    preferred_side: null,
    phone_country_code: null,
    phone_number: null,
    email: null,
  };
}

/** `applyPlayerIdentity` for a nullable player (e.g. an embed that may be null). */
export function applyPlayerIdentityOrNull<T extends PlayerLike>(
  player: T | null | undefined,
  directory: PlayerDirectory,
): (T & { name: string }) | null {
  return player ? applyPlayerIdentity(player, directory) : null;
}

/** Fills identity on `player_1`/`player_2` of each team row. */
export function applyTeamIdentities<
  T extends { player_1?: PlayerLike | null; player_2?: PlayerLike | null },
>(teams: T[], directory: PlayerDirectory): T[] {
  return teams.map((team) => ({
    ...team,
    player_1: applyPlayerIdentityOrNull(team.player_1, directory),
    player_2: applyPlayerIdentityOrNull(team.player_2, directory),
  }));
}

/**
 * Walks a server-built payload (e.g. ladder page data) and fills `name` /
 * `image_link` from the directory on every object that looks like a player
 * (`player_id` + `name` + `nickname`). Returns the input unchanged when the
 * directory is empty, so non-members keep the masked server values.
 */
export function overlayPlayerIdentitiesDeep<T>(
  value: T,
  directory: PlayerDirectory,
): T {
  if (directory.size === 0) return value;
  const visit = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(visit);
    if (!node || typeof node !== "object") return node;
    const obj = node as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(obj)) out[key] = visit(child);
    if ("player_id" in obj && "name" in obj && "nickname" in obj) {
      const entry = directory.get(String(obj.player_id));
      if (entry) {
        out.name = entry.name ?? out.name;
        if ("image_link" in obj) out.image_link = entry.image_link;
      }
    }
    return out;
  };
  return visit(value) as T;
}
