import { NextRequest, NextResponse } from "next/server";
import {
  getServerUserClient,
  getServerServiceClient,
} from "@/app/api/_lib/supabase";
import { isUserAdmin } from "@/app/api/_lib/admin-check";
import { fetchPlayerPrefs } from "@/lib/notificationPreferences";
import { selectPlayerForUser } from "@/app/api/_lib/currentPlayer";

export async function GET(request: NextRequest) {
  const authorization = request.headers.get("Authorization") ?? "";
  if (!authorization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userClient = getServerUserClient(authorization);
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();
  if (authError || !user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const serviceClient = getServerServiceClient();

  const { data: player, error: lookupError } = await selectPlayerForUser(serviceClient, user, "player_id");

  if (lookupError || !player) {
    return NextResponse.json({ error: "Player not found" }, { status: 404 });
  }

  let targetPlayerId = player.player_id as number;
  const queryPlayerIdParam = request.nextUrl.searchParams.get("player_id");
  if (queryPlayerIdParam) {
    const requestedId = Number(queryPlayerIdParam);
    if (requestedId && requestedId !== targetPlayerId) {
      const { isAdmin } = await isUserAdmin(serviceClient, user.id);
      if (isAdmin) targetPlayerId = requestedId;
    }
  }

  const prefs = await fetchPlayerPrefs(serviceClient, targetPlayerId);
  return NextResponse.json({ notification_preferences: prefs });
}
