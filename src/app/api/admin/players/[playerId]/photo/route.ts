import { NextResponse } from "next/server";
import { getAuthorizedAdminClient, normalizeRequiredPositiveInteger } from "@/app/api/admin/_lib/auth";

const ALLOWED_TYPES = ["image/jpeg", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

/**
 * POST /api/admin/players/[playerId]/photo (multipart, field "file"): set a player's photo.
 * The browser crops and resizes it to a square first (Admin › Players › Photo).
 * DELETE removes the photo (the player shows initials).
 */
export async function POST(request: Request, { params }: { params: Promise<{ playerId: string }> }) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const playerId = normalizeRequiredPositiveInteger((await params).playerId);
  if (playerId === null) return NextResponse.json({ error: "Bad player id." }, { status: 400 });

  let file: FormDataEntryValue | null = null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }
  if (!(file instanceof File)) return NextResponse.json({ error: "No file provided." }, { status: 400 });
  if (!ALLOWED_TYPES.includes(file.type)) return NextResponse.json({ error: "Photos must be JPEG or WebP." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That photo is too large." }, { status: 400 });

  const db = auth.supabase;
  const { data: player, error: readError } = await db.from("players").select("player_id").eq("player_id", playerId).maybeSingle();
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  if (!player) return NextResponse.json({ error: "Player not found." }, { status: 404 });

  const ext = file.type === "image/webp" ? "webp" : "jpg";
  const path = `${playerId}/${Date.now()}.${ext}`;
  const { error: uploadError } = await db.storage
    .from("player-avatars")
    .upload(path, await file.arrayBuffer(), { contentType: file.type, upsert: true });
  if (uploadError) {
    console.error("[admin/players/photo] upload", uploadError);
    return NextResponse.json({ error: "Upload failed." }, { status: 500 });
  }
  const imageLink = db.storage.from("player-avatars").getPublicUrl(path).data.publicUrl;

  const { error: updateError } = await db.from("players").update({ image_link: imageLink }).eq("player_id", playerId);
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
  return NextResponse.json({ ok: true, image_link: imageLink });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ playerId: string }> }) {
  const auth = await getAuthorizedAdminClient(request);
  if (!auth.ok) return auth.response;
  const playerId = normalizeRequiredPositiveInteger((await params).playerId);
  if (playerId === null) return NextResponse.json({ error: "Bad player id." }, { status: 400 });
  const { error } = await auth.supabase.from("players").update({ image_link: null }).eq("player_id", playerId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
