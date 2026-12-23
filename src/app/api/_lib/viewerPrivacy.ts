import { getServerUserClient } from "@/app/api/_lib/supabase";
import { applyPlayerIdentity, EMPTY_DIRECTORY } from "@/lib/playerPrivacy";

/**
 * Whether the caller (from the request's Authorization header) is a league
 * member or admin. API routes that read players with the service client and
 * return them to possibly-anonymous callers must mask identity for
 * non-members (see src/lib/playerPrivacy.ts).
 */
export async function callerIsMember(
  authorization: string | null | undefined,
): Promise<boolean> {
  if (!authorization?.startsWith("Bearer ")) return false;
  try {
    const { data, error } = await getServerUserClient(authorization).rpc(
      "is_member",
    );
    return !error && data === true;
  } catch {
    return false;
  }
}

type PlayerLike = {
  player_id?: number | string | null;
  name?: string | null;
  nickname?: string | null;
  image_link?: string | null;
};

/** Leaves the player as-is for members; otherwise nickname only, no photo. */
export function maskPlayerForViewer<T extends PlayerLike>(
  player: T,
  isMember: boolean,
): T {
  if (isMember) return player;
  return applyPlayerIdentity(player, EMPTY_DIRECTORY);
}
