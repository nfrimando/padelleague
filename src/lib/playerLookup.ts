import { supabase } from "@/lib/supabase";

export const PLAYER_LOOKUP_REGISTER_SELECT =
  "player_id, name, is_profile_complete";
export const PLAYER_LOOKUP_DASHBOARD_SELECT = "*";

type FetchPlayerByEmailOptions = {
  /** The signed-in user's email. Only used as a "signed in?" guard. */
  email: string | null | undefined;
  /** Kept for call-site compatibility; the RPC always returns the full row. */
  select?: string;
};

/**
 * The signed-in user's own `players` row.
 *
 * Goes through the `get_my_player` RPC (matches the caller's auth email
 * server-side) because the browser may not read `players.email` directly; see
 * the Privacy section of CLAUDE.md.
 */
export async function fetchPlayerByEmail<T>(
  options: FetchPlayerByEmailOptions,
): Promise<{ player: T | null; error: string | null }> {
  if (!options.email) {
    return { player: null, error: null };
  }

  const { data, error } = await supabase.rpc("get_my_player");

  if (error) {
    return {
      player: null,
      error: error.message || "Failed to load player by email.",
    };
  }

  const rows = Array.isArray(data) ? data : data ? [data] : [];
  return { player: ((rows[0] ?? null) as T | null), error: null };
}
