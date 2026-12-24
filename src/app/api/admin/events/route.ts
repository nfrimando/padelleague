import { NextResponse } from "next/server";
import { getAuthorizedAdminClient } from "@/app/api/admin/_lib/auth";
import { EventRestrictions } from "@/lib/types";
import {
  parseSignupMode,
  reconcileSignupModeChange,
} from "@/app/api/events/_lib/signupMode";

function parseRestrictions(value: unknown): EventRestrictions | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Record<string, unknown>;
  const restrictions: EventRestrictions = {};
  if (typeof r.min_rating === "number") restrictions.min_rating = r.min_rating;
  if (typeof r.max_rating === "number") restrictions.max_rating = r.max_rating;
  return Object.keys(restrictions).length > 0 ? restrictions : null;
}

/**
 * The stored `status` follows the dates (displayStatus derives it the same way), so admins never
 * set it by hand. `today` is the league's local date.
 */
function statusFromDates(start: string | null, end: string | null): "upcoming" | "ongoing" | "completed" {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
  if (end && today > end) return "completed";
  if (start && today < start) return "upcoming";
  return start ? "ongoing" : "upcoming";
}

/** Fee in, `registration_fee` + `requires_payment` out. Empty or 0 = free. */
function feeFields(value: unknown): Record<string, unknown> | null {
  if (value === undefined) return null;
  const fee = typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
  // registration_fee is NOT NULL; a free event keeps whatever is stored and just stops asking.
  return fee ? { registration_fee: fee, requires_payment: true } : { requires_payment: false };
}

/**
 * The event's standings page: a static HTML in `public/` (`/11.html`) or an https URL.
 * A bare `11.html` becomes `/11.html`. Empty = none; anything else is invalid.
 */
function standingsPath(value: unknown): { ok: true; value: string | null } | { ok: false } {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return { ok: true, value: null };
  if (raw.startsWith("/") || raw.startsWith("https://")) return { ok: true, value: raw };
  if (/^[\w.-]+\.html?$/i.test(raw)) return { ok: true, value: `/${raw}` };
  return { ok: false };
}

const BAD_STANDINGS = "The standings page must be a path like /11.html or an https:// link.";

/** GET /api/admin/events — list all events */
export async function GET(request: Request) {
  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;

  const { supabase } = authResult;
  const url = new URL(request.url);
  const includeDeleted =
    url.searchParams.get("include_deleted")?.toLowerCase() === "true";

  let query = supabase.from("events").select("*");
  if (!includeDeleted) {
    query = query.is("deleted_at", null);
  }

  const { data, error } = await query.order("event_id", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ events: data });
}

/** POST /api/admin/events — create an event, as a draft.
 *  Body: { name, start_date, event_type?, end_date?, registration_fee?, signup_mode?, … }
 */
export async function POST(request: Request) {
  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const startDate =
    typeof body.start_date === "string" && body.start_date.trim() ? body.start_date.trim() : null;
  if (!startDate) {
    return NextResponse.json({ error: "start_date is required." }, { status: 400 });
  }
  // One-day events are the common case: the end date defaults to the start.
  const endDate =
    typeof body.end_date === "string" && body.end_date.trim() ? body.end_date.trim() : startDate;
  if (endDate < startDate) {
    return NextResponse.json({ error: "The end date can't be before the start date." }, { status: 400 });
  }
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : null;
  if (!name) {
    return NextResponse.json({ error: "name is required." }, { status: 400 });
  }
  const text = (key: string) =>
    typeof body[key] === "string" && (body[key] as string).trim() ? (body[key] as string).trim() : null;

  const standings = standingsPath(body.url_link);
  if (!standings.ok) return NextResponse.json({ error: BAD_STANDINGS }, { status: 400 });

  const insert: Record<string, unknown> = {
    name,
    event_type: text("event_type") ?? "open_event",
    start_date: startDate,
    end_date: endDate,
    signup_deadline: text("signup_deadline"),
    ...(feeFields(body.registration_fee) ?? { requires_payment: false }),
    payment_instructions: text("payment_instructions"),
    registration_status: body.registration_status === "closed" ? "closed" : "open",
    status: statusFromDates(startDate, endDate),
    image_url: text("image_url"),
    url_link: standings.value,
    description: text("description"),
    format: text("format"),
    player_limit: typeof body.player_limit === "number" && body.player_limit > 0 ? body.player_limit : null,
    notes: text("notes"),
    restrictions: parseRestrictions(body.restrictions),
    signup_mode: parseSignupMode(body.signup_mode) ?? "individual",
    is_rated: body.is_rated !== false,
    // New events start hidden; Publish makes them public.
    visibility: "draft",
  };

  const { supabase } = authResult;

  const { data, error } = await supabase
    .from("events")
    .insert(insert)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ event: data }, { status: 201 });
}

/** PATCH /api/admin/events/:eventId — update an event's fields */
export async function PATCH(request: Request) {
  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const eventId = typeof body.event_id === "number" ? body.event_id : null;
  if (!eventId) {
    return NextResponse.json({ error: "event_id is required." }, { status: 400 });
  }

  const update: Record<string, unknown> = {};
  if (typeof body.registration_status === "string") {
    update.registration_status = body.registration_status;
  }
  if (typeof body.status === "string") update.status = body.status;
  if (typeof body.name === "string") update.name = body.name;
  if (typeof body.event_type === "string") update.event_type = body.event_type;
  if (typeof body.start_date === "string" && body.start_date.trim()) update.start_date = body.start_date.trim();
  if (typeof body.end_date === "string") update.end_date = body.end_date.trim() || null;
  if (Object.prototype.hasOwnProperty.call(body, "signup_deadline")) {
    update.signup_deadline = typeof body.signup_deadline === "string" && body.signup_deadline.trim() ? body.signup_deadline.trim() : null;
  }
  if (Object.prototype.hasOwnProperty.call(body, "image_url")) {
    update.image_url = typeof body.image_url === "string" && body.image_url.trim() ? body.image_url.trim() : null;
  }
  if (Object.prototype.hasOwnProperty.call(body, "url_link")) {
    const standings = standingsPath(body.url_link);
    if (!standings.ok) return NextResponse.json({ error: BAD_STANDINGS }, { status: 400 });
    update.url_link = standings.value;
  }
  if (Object.prototype.hasOwnProperty.call(body, "description")) {
    update.description = typeof body.description === "string" && body.description.trim() ? body.description.trim() : null;
  }
  if (Object.prototype.hasOwnProperty.call(body, "format")) {
    update.format = typeof body.format === "string" && body.format.trim() ? body.format.trim() : null;
  }
  if (Object.prototype.hasOwnProperty.call(body, "player_limit")) {
    update.player_limit = typeof body.player_limit === "number" && body.player_limit > 0 ? body.player_limit : null;
  }
  if (Object.prototype.hasOwnProperty.call(body, "notes")) {
    update.notes = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim() : null;
  }
  if (Object.prototype.hasOwnProperty.call(body, "payment_instructions")) {
    update.payment_instructions = typeof body.payment_instructions === "string" && body.payment_instructions.trim() ? body.payment_instructions.trim() : null;
  }
  const fee = feeFields(body.registration_fee);
  if (fee) Object.assign(update, fee);
  if (typeof body.is_rated === "boolean") update.is_rated = body.is_rated;
  if (Object.prototype.hasOwnProperty.call(body, "restrictions")) {
    update.restrictions = parseRestrictions(body.restrictions);
  }
  if (Object.prototype.hasOwnProperty.call(body, "deleted_at") && body.deleted_at === null) {
    update.deleted_at = null;
  }
  if (typeof body.visibility === "string" && (body.visibility === "draft" || body.visibility === "published")) {
    update.visibility = body.visibility;
  }
  const nextSignupMode = parseSignupMode(body.signup_mode);
  if (nextSignupMode) update.signup_mode = nextSignupMode;

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "No fields to update." }, { status: 400 });
  }

  const { supabase } = authResult;

  // Keep the stored status in step with the dates unless the caller set it explicitly.
  if (update.status === undefined && ("start_date" in update || "end_date" in update)) {
    const { data: current } = await supabase
      .from("events")
      .select("start_date, end_date")
      .eq("event_id", eventId)
      .maybeSingle();
    const start = (update.start_date as string | undefined) ?? (current?.start_date as string | null) ?? null;
    const end = "end_date" in update ? (update.end_date as string | null) : ((current?.end_date as string | null) ?? null);
    update.status = statusFromDates(start, end);
  }

  // Reconcile existing signups before the mode actually changes.
  if (nextSignupMode) {
    const { data: current } = await supabase
      .from("events")
      .select("signup_mode")
      .eq("event_id", eventId)
      .maybeSingle();

    const reconciled = await reconcileSignupModeChange(
      supabase,
      eventId,
      parseSignupMode(current?.signup_mode) ?? "individual",
      nextSignupMode,
    );
    if (!reconciled.ok) {
      return NextResponse.json({ error: reconciled.error }, { status: 409 });
    }
  }

  const { data, error } = await supabase
    .from("events")
    .update(update)
    .eq("event_id", eventId)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  return NextResponse.json({ event: data });
}

/** DELETE /api/admin/events — soft-delete (archive) an event
 *  Body: { event_id }
 */
export async function DELETE(request: Request) {
  const authResult = await getAuthorizedAdminClient(request);
  if (!authResult.ok) return authResult.response;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const eventId = typeof body.event_id === "number" ? body.event_id : null;
  if (!eventId) {
    return NextResponse.json({ error: "event_id is required." }, { status: 400 });
  }

  const { supabase } = authResult;

  const { count, error: signupError } = await supabase
    .from("signups_events")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .neq("status", "cancelled");

  if (signupError) {
    return NextResponse.json({ error: signupError.message }, { status: 500 });
  }

  if ((count ?? 0) > 0) {
    return NextResponse.json(
      {
        error: "Event has active signups. Cancel all signups before archiving.",
      },
      { status: 409 },
    );
  }

  const { data, error } = await supabase
    .from("events")
    .update({ deleted_at: new Date().toISOString() })
    .eq("event_id", eventId)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  return NextResponse.json({ event: data });
}
