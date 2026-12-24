import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PlayerRow = Record<string, any>;

/**
 * The signed-in user's own `players` row, selected with `columns`, through a service client.
 *
 * Matches `players.auth_user_id = user.id` first, then falls back to the email for rows not
 * linked yet (the same rule as `get_my_player` / `is_member`; migration 20261228000005).
 * Never match a player to a sign-in by email directly: use this.
 */
export async function selectPlayerForUser(
  db: SupabaseClient,
  user: { id: string; email?: string | null } | null | undefined,
  columns: string,
): Promise<{ data: PlayerRow | null; error: PostgrestError | null }> {
  if (!user) return { data: null, error: null };

  const byId = await db.from("players").select(columns).eq("auth_user_id", user.id).maybeSingle();
  if (!byId.error && byId.data) return { data: byId.data as PlayerRow, error: null };

  const email = user.email?.trim();
  if (!email) return { data: null, error: byId.error };

  const byEmail = await db.from("players").select(columns).eq("email", email).maybeSingle();
  return { data: (byEmail.data as PlayerRow | null) ?? null, error: byEmail.error };
}
