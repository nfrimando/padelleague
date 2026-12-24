import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { notifySignupPaidConfirmed } from "@/lib/email/notifications/signupPaidConfirmed";

// Payments are recorded by an admin after the player pays the organizer directly (no payment
// integration). Recording one never changes the signup's status: approval is a separate mark.
const ALLOWED_METHODS = ["gcash", "cash", "bank_transfer", "other"] as const;
type PaymentMethod = (typeof ALLOWED_METHODS)[number];

async function signupId(params: Promise<{ signupId: string }>): Promise<string> {
  return (await params).signupId.trim();
}

/** POST /api/admin/signups/:signupId/payment — mark paid. Body: { method, amount, notes? } */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ signupId: string }> },
) {
  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;

  const id = await signupId(params);
  if (!id) return NextResponse.json({ error: "signupId is required." }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const method = ALLOWED_METHODS.includes(body.method as PaymentMethod) ? (body.method as PaymentMethod) : null;
  if (!method) {
    return NextResponse.json({ error: `method must be one of ${ALLOWED_METHODS.join(", ")}.` }, { status: 400 });
  }
  const amount = typeof body.amount === "number" && body.amount > 0 ? body.amount : null;
  if (!amount) return NextResponse.json({ error: "amount must be a positive number." }, { status: 400 });
  const notes = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim() : null;

  const { supabase, userId } = authResult;

  const { data: signup, error: signupError } = await supabase
    .from("signups_events")
    .select("id, player_id, event_id")
    .eq("id", id)
    .maybeSingle();
  if (signupError) return NextResponse.json({ error: signupError.message }, { status: 500 });
  if (!signup) return NextResponse.json({ error: "Signup not found." }, { status: 404 });

  const { count: alreadyPaid } = await supabase
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("signup_id", id)
    .eq("status", "paid");
  if ((alreadyPaid ?? 0) > 0) {
    return NextResponse.json({ error: "This signup is already marked paid." }, { status: 409 });
  }

  const { data: payment, error: paymentError } = await supabase
    .from("payments")
    .insert({
      signup_id: id,
      player_id: signup.player_id,
      event_id: signup.event_id,
      amount,
      currency: "PHP",
      method,
      status: "paid",
      notes,
      paid_at: new Date().toISOString(),
      recorded_by: userId,
    })
    .select("id")
    .single();
  if (paymentError || !payment) {
    return NextResponse.json({ error: paymentError?.message ?? "Failed to record payment." }, { status: 500 });
  }

  // A receipt for the player.
  if (signup.player_id) {
    const [{ data: player }, { data: event }] = await Promise.all([
      supabase.from("players").select("name, nickname, email").eq("player_id", signup.player_id).maybeSingle(),
      supabase.from("events").select("name").eq("event_id", signup.event_id).maybeSingle(),
    ]);
    if (player?.email) {
      await notifySignupPaidConfirmed({
        playerId: signup.player_id,
        playerEmail: player.email,
        playerName: player.name ?? null,
        playerNickname: player.nickname ?? null,
        eventId: signup.event_id,
        eventName: event?.name ?? null,
      }).catch((err) => console.error("[email] notifySignupPaidConfirmed failed:", err));
    }
  }

  return NextResponse.json({ ok: true, payment_id: payment.id });
}

/** DELETE /api/admin/signups/:signupId/payment — undo a mark-paid (manual payments only). */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ signupId: string }> },
) {
  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;

  const id = await signupId(params);
  if (!id) return NextResponse.json({ error: "signupId is required." }, { status: 400 });

  // Old PayMongo payments are kept as history.
  const { data, error } = await authResult.supabase
    .from("payments")
    .delete()
    .eq("signup_id", id)
    .eq("status", "paid")
    .neq("method", "paymongo")
    .select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "No manual payment to remove." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
