"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { Event } from "@/lib/types";
import { Button, Chip, ConfirmButton, Field, MoreOptions, Notice, Segmented, Sheet, adminFetch, errorMessage, inputCls } from "../ui";
import { eventLabel, invalidateAdminEvents } from "../useAdminLookups";
import { EventRoster } from "./EventRoster";

const EVENT_TYPES = [
  { value: "open_event", label: "Open event" },
  { value: "league_season", label: "Season" },
  { value: "king_of_the_court", label: "King of the Court" },
] as const;

type Form = {
  name: string;
  event_type: string;
  start_date: string;
  end_date: string;
  fee: string;
  payment_instructions: string;
  signup_deadline: string;
  player_limit: string;
  signup_mode: "individual" | "paired";
  format: string;
  description: string;
  image_url: string;
  is_rated: boolean;
  notes: string;
};

function formOf(e: Event | null): Form {
  return {
    name: e?.name ?? "",
    event_type: e?.event_type ?? "open_event",
    start_date: e?.start_date ?? "",
    end_date: e?.end_date && e.end_date !== e.start_date ? e.end_date : "",
    fee: e && e.requires_payment !== false && e.registration_fee ? String(e.registration_fee) : "",
    payment_instructions: e?.payment_instructions ?? "",
    signup_deadline: e?.signup_deadline ?? "",
    player_limit: e?.player_limit ? String(e.player_limit) : "",
    signup_mode: e?.signup_mode === "paired" ? "paired" : "individual",
    format: e?.format ?? "",
    description: e?.description ?? "",
    image_url: e?.image_url ?? "",
    is_rated: e?.is_rated ?? true,
    notes: e?.notes ?? "",
  };
}

function payloadOf(f: Form) {
  return {
    name: f.name.trim(),
    event_type: f.event_type,
    start_date: f.start_date,
    end_date: f.end_date || f.start_date,
    registration_fee: f.fee.trim() ? Number(f.fee) : 0,
    payment_instructions: f.payment_instructions,
    signup_deadline: f.signup_deadline,
    player_limit: f.player_limit.trim() ? Number(f.player_limit) : null,
    signup_mode: f.signup_mode,
    format: f.format,
    description: f.description,
    image_url: f.image_url,
    is_rated: f.is_rated,
    notes: f.notes,
  };
}

/**
 * Create or edit an event. A new event needs a name and a start date; it's saved as a draft so it
 * can be checked before Publish. An existing event also shows publish, registration and the roster.
 */
export function EventSheet({
  event,
  onClose,
  onCreated,
  onDone,
}: {
  event: Event | null;
  onClose: () => void;
  onCreated: (id: number, message: string) => void;
  onDone: (message: string) => void;
}) {
  const isNew = !event;
  const [form, setForm] = useState<Form>(() => formOf(event));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const changed = JSON.stringify(form) !== JSON.stringify(formOf(event));
  const feeNum = Number(form.fee);
  const blocker = !form.name.trim()
    ? "Give it a name."
    : !form.start_date
      ? "Pick the start date."
      : form.end_date && form.end_date < form.start_date
        ? "The end date is before the start."
        : form.fee.trim() && (!Number.isFinite(feeNum) || feeNum < 0)
          ? "The fee must be a number."
          : null;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    setSaved(null);
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const save = () =>
    run("save", async () => {
      if (isNew) {
        const res = await adminFetch<{ event: Event }>("/api/admin/events", "POST", payloadOf(form));
        invalidateAdminEvents();
        onCreated(res.event.event_id, `${form.name.trim()} created as a draft. Publish it when it's ready.`);
      } else {
        await adminFetch("/api/admin/events", "PATCH", { event_id: event.event_id, ...payloadOf(form) });
        invalidateAdminEvents();
        setSaved("Saved.");
      }
    });

  const patch = (key: string, body: Record<string, unknown>, message: string) =>
    run(key, async () => {
      await adminFetch("/api/admin/events", "PATCH", { event_id: event!.event_id, ...body });
      invalidateAdminEvents();
      setSaved(message);
    });

  const publish = (on: boolean) =>
    run("publish", async () => {
      await adminFetch(`/api/admin/events/${event!.event_id}/${on ? "publish" : "unpublish"}`, "POST");
      invalidateAdminEvents();
      setSaved(on ? "Published. It's now on /events." : "Back to draft. Only admins can see it.");
    });

  const archive = () =>
    run("delete", async () => {
      await adminFetch("/api/admin/events", "DELETE", { event_id: event!.event_id });
      invalidateAdminEvents();
      onDone(`${eventLabel(event!)} deleted.`);
    });

  const isDraft = event?.visibility === "draft";
  const regOpen = event?.registration_status === "open";

  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? "New event" : eventLabel(event)}
      subtitle={
        isNew ? (
          "A name and a date to start. It stays a draft until you publish it."
        ) : (
          <span className="flex flex-wrap items-center gap-1.5">
            <Chip tone={isDraft ? "amber" : "emerald"}>{isDraft ? "draft" : "published"}</Chip>
            <Chip tone={regOpen ? "cyan" : "slate"}>{regOpen ? "signups open" : "signups closed"}</Chip>
          </span>
        )
      }
      footer={
        <>
          {blocker && changed && <span className="mr-auto text-xs text-slate-500">{blocker}</span>}
          {!isNew && saved && !changed && <span className="mr-auto text-xs text-emerald-300">{saved}</span>}
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button variant="primary" busy={busy === "save"} disabled={!!blocker || !changed || !!busy} onClick={() => void save()}>
            {isNew ? "Create draft" : "Save changes"}
          </Button>
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}

      {!isNew && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant={isDraft ? "primary" : "secondary"}
            busy={busy === "publish"}
            disabled={!!busy}
            onClick={() => void publish(isDraft)}
          >
            {isDraft ? "Publish" : "Unpublish"}
          </Button>
          <Button
            busy={busy === "reg"}
            disabled={!!busy}
            onClick={() =>
              void patch(
                "reg",
                { registration_status: regOpen ? "closed" : "open" },
                regOpen ? "Signups closed." : "Signups open.",
              )
            }
          >
            {regOpen ? "Close signups" : "Open signups"}
          </Button>
          {!isDraft && (
            <Link
              href={`/events/${event.event_id}`}
              target="_blank"
              className="inline-flex items-center gap-1 px-2 text-xs text-slate-400 hover:text-[#00C8DC]"
            >
              Public page <ExternalLink className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}

      <Field label="Name">
        <input autoFocus={isNew} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Season 12" className={inputCls} />
      </Field>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-300">Type</span>
        <Segmented ariaLabel="Event type" value={form.event_type} options={EVENT_TYPES} onChange={(v) => set("event_type", v)} />
      </div>

      <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2">
        <Field label="Starts">
          <input type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Ends" optional hint="Leave empty for a one-day event.">
          <input type="date" value={form.end_date} min={form.start_date || undefined} onChange={(e) => set("end_date", e.target.value)} className={inputCls} />
        </Field>
      </div>

      <MoreOptions
        label="Entry and signups"
        summary={[form.fee ? `₱${form.fee}` : "free", form.signup_mode === "paired" ? "pairs" : null, form.player_limit && `${form.player_limit} players`]
          .filter(Boolean)
          .join(" · ")}
      >
        <Field label="Entry fee (₱)" optional hint="Empty means free. Players pay you directly; you mark them paid on the roster.">
          <input inputMode="decimal" value={form.fee} onChange={(e) => set("fee", e.target.value)} className={`${inputCls} sm:w-40`} />
        </Field>
        {form.fee.trim() && (
          <Field label="How to pay" optional hint="Shown to approved players, e.g. a GCash number.">
            <textarea rows={2} value={form.payment_instructions} onChange={(e) => set("payment_instructions", e.target.value)} className={inputCls} />
          </Field>
        )}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-300">Sign up as</span>
          <Segmented
            ariaLabel="Signup mode"
            value={form.signup_mode}
            options={[
              { value: "individual", label: "Individuals" },
              { value: "paired", label: "Pairs" },
            ]}
            onChange={(v) => set("signup_mode", v)}
          />
        </div>
        <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2">
          <Field label="Signup deadline" optional>
            <input type="date" value={form.signup_deadline} onChange={(e) => set("signup_deadline", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Player limit" optional>
            <input inputMode="numeric" value={form.player_limit} onChange={(e) => set("player_limit", e.target.value.replace(/\D/g, ""))} className={inputCls} />
          </Field>
        </div>
      </MoreOptions>

      <MoreOptions label="Page content" summary={[form.description && "description", form.format && "format", form.image_url && "image"].filter(Boolean).join(" · ") || "description, format, image"}>
        <Field label="Description" optional>
          <textarea rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Format" optional hint="e.g. Round robin, 2 sets">
          <input value={form.format} onChange={(e) => set("format", e.target.value)} className={inputCls} />
        </Field>
        <Field label="Image URL" optional>
          <input type="url" value={form.image_url} onChange={(e) => set("image_url", e.target.value)} className={inputCls} />
        </Field>
        <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-slate-300">
          <span>
            Rated
            <span className="ml-2 text-xs text-slate-500">Results change player ratings</span>
          </span>
          <input type="checkbox" checked={form.is_rated} onChange={(e) => set("is_rated", e.target.checked)} className="h-4 w-4 cursor-pointer accent-[#00C8DC]" />
        </label>
        <Field label="Private notes" optional hint="Admins only.">
          <textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} className={inputCls} />
        </Field>
      </MoreOptions>

      {!isNew && <EventRoster event={event} />}

      {!isNew && (
        <div className="border-t border-slate-800 pt-4">
          <ConfirmButton label="Delete event" confirmLabel="Delete it" busy={busy === "delete"} onConfirm={() => void archive()} />
          <p className="mt-1 text-[11px] text-slate-500">Only possible once every signup is declined or withdrawn.</p>
        </div>
      )}
    </Sheet>
  );
}
