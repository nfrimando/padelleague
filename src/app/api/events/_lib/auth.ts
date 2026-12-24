import {
  getServerServiceClient,
  getServerUserClient,
} from "@/app/api/_lib/supabase";
import { isUserAdmin } from "@/app/api/_lib/admin-check";
import { selectPlayerForUser } from "@/app/api/_lib/currentPlayer";

export async function resolveCallerPlayerId(
  authorization: string | null,
): Promise<number | null> {
  if (!authorization?.startsWith("Bearer ")) return null;
  try {
    const userClient = getServerUserClient(authorization);
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user?.email) return null;
    const serviceClient = getServerServiceClient();
    const { data: player } = await selectPlayerForUser(serviceClient, user, "player_id");
    return player?.player_id ?? null;
  } catch {
    return null;
  }
}

export async function isAdminUser(authorization: string | null): Promise<boolean> {
  if (!authorization?.startsWith("Bearer ")) return false;
  try {
    const userClient = getServerUserClient(authorization);
    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) return false;
    const serviceClient = getServerServiceClient();
    const { isAdmin } = await isUserAdmin(serviceClient, user.id);
    return isAdmin;
  } catch {
    return false;
  }
}
