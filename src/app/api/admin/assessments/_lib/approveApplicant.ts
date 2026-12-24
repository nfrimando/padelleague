import type { SupabaseClient } from "@supabase/supabase-js";

export type ApproveApplicantResult =
  | {
      ok: true;
      playerId: number;
      linkedExisting: boolean;
      /** The applicant as applied, for the welcome email. */
      applicant: { name: string; nickname: string; email: string | null };
    }
  | { ok: false; status: number; error: string };

/**
 * Turn an approved membership application into a player.
 *
 * - No player with the applicant's email: create one with `initial_rating` (the DB trigger
 *   writes the `initial_rating` ledger event).
 * - A player with that email already exists: link the application to them and leave their
 *   rating alone (overwriting `initial_rating` would rewrite their whole history).
 *
 * Then marks the application `accepted`.
 */
export async function approveApplicant(
  client: SupabaseClient,
  applicationId: string,
  rating: number,
  notes: string | null,
): Promise<ApproveApplicantResult> {
  const { data: app, error } = await client
    .from("signups_players")
    .select("id, status, player_id, applicant_name, applicant_nickname, applicant_email, applicant_image_url")
    .eq("id", applicationId)
    .maybeSingle();

  if (error) return { ok: false, status: 500, error: error.message };
  if (!app) return { ok: false, status: 404, error: "Application not found." };
  if (app.status !== "registered" || app.player_id !== null) {
    return { ok: false, status: 409, error: "This application has already been reviewed." };
  }

  const name = (app.applicant_name as string | null)?.trim();
  const nickname = (app.applicant_nickname as string | null)?.trim();
  const email = (app.applicant_email as string | null)?.trim() || null;
  if (!name || !nickname) return { ok: false, status: 422, error: "The application is missing a name or nickname." };

  let playerId: number | null = null;
  let linkedExisting = false;

  if (email) {
    const { data: existing, error: existingError } = await client
      .from("players")
      .select("player_id")
      .eq("email", email)
      .maybeSingle();
    if (existingError) return { ok: false, status: 500, error: existingError.message };
    if (existing?.player_id) {
      playerId = Number(existing.player_id);
      linkedExisting = true;
    }
  }

  if (playerId === null) {
    const { data: created, error: createError } = await client
      .from("players")
      .insert({
        name,
        nickname,
        email,
        image_link: (app.applicant_image_url as string | null) ?? null,
        is_profile_complete: true,
        initial_rating: rating,
      })
      .select("player_id")
      .single();
    if (createError || !created) {
      return { ok: false, status: 500, error: createError?.message ?? "Failed to create the player." };
    }
    playerId = Number(created.player_id);
  }

  const { error: updateError } = await client
    .from("signups_players")
    .update({ status: "accepted", player_id: playerId, ...(notes ? { notes } : {}) })
    .eq("id", applicationId);
  if (updateError) return { ok: false, status: 500, error: updateError.message };

  return { ok: true, playerId, linkedExisting, applicant: { name, nickname, email } };
}
