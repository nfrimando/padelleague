"use client";

import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { displayStatus } from "@/app/events/eventDisplay";
import type { Event } from "@/lib/types";
import { todayLocal } from "../matches/matchForm";
import { StepActions, StepNav, StepPanel, nextStep, useStep, type Step } from "../steps";
import { Button, Chip, ConfirmButton, Field, Notice, Segmented, Sheet, adminFetch, errorMessage, inputCls } from "../ui";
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
  standings_url: string;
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
    standings_url: e?.url_link ?? "",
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
    url_link: f.standings_url,
    is_rated: f.is_rated,
    notes: f.notes,
  };
}

type StepKey = "basics" | "signups" | "page" | "publish" | "roster";

const STEP_FIELDS: Record<StepKey, (keyof Form)[]> = {
  basics: ["name", "event_type", "start_date", "end_date"],
  signups: ["fee", "payment_instructions", "signup_mode", "signup_deadline", "player_limit"],
  page: ["description", "format", "image_url", "standings_url", "is_rated", "notes"],
  publish: [],
  roster: [],
};

function blockerOf(f: Form): string | null {
  const feeNum = Number(f.fee);
  return !f.name.trim()
    ? "Give it a name."
    : !f.start_date
      ? "Pick the start date."
      : f.end_date && f.end_date < f.start_date
        ? "The end date is before the start."
        : f.fee.trim() && (!Number.isFinite(feeNum) || feeNum < 0)
          ? "The fee must be a number."
          : f.standings_url.trim() && !/^(\/|https:\/\/|[\w.-]+\.html?$)/i.test(f.standings_url.trim())
            ? "The standings page must be a path like /11.html."
            : null;
}

/**
 * Create or edit an event. A new event needs a name and a start date; it's saved as a draft.
 * An existing event is filled in one category at a time: Name & dates · Signups & fee ·
 * Event page · Publish · Roster.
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
  return event ? (
    <EventSteps event={event} onClose={onClose} onDone={onDone} />
  ) : (
    <NewEventSheet onClose={onClose} onCreated={onCreated} />
  );
}

function NewEventSheet({ onClose, onCreated }: { onClose: () => void; onCreated: (id: number, message: string) => void }) {
  const [form, setForm] = useState<Form>(() => formOf(null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const blocker = blockerOf(form);

  const create = async () => {
    if (blocker) return;
    setBusy(true);
    setError(null);
    try {
      const res = await adminFetch<{ event: Event }>("/api/admin/events", "POST", payloadOf(form));
      invalidateAdminEvents();
      onCreated(res.event.event_id, `${form.name.trim()} created as a draft. Fill in the rest, then publish it.`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="New event"
      subtitle="A name and a date to start. Signups, fee and the page come next; it stays a draft until you publish."
      footer={
        <>
          {blocker && form.name && <span className="mr-auto text-xs text-slate-500">{blocker}</span>}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={busy} disabled={!!blocker} onClick={() => void create()}>Create draft</Button>
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      <BasicsFields form={form} set={set} autoFocus />
    </Sheet>
  );
}

function BasicsFields({
  form,
  set,
  autoFocus,
}: {
  form: Form;
  set: <K extends keyof Form>(key: K, value: Form[K]) => void;
  autoFocus?: boolean;
}) {
  return (
    <>
      <Field label="Name">
        <input autoFocus={autoFocus} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Season 12" className={inputCls} />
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
    </>
  );
}

function EventSteps({ event, onClose, onDone }: { event: Event; onClose: () => void; onDone: (message: string) => void }) {
  const saved = formOf(event);
  const [form, setForm] = useState<Form>(saved);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const isDraft = event.visibility === "draft";
  const regOpen = event.registration_status === "open";
  const past = displayStatus(event, todayLocal()) === "completed";
  const dirtyKeys = (Object.keys(form) as (keyof Form)[]).filter((k) => form[k] !== saved[k]);
  const dirtyIn = (k: StepKey) => STEP_FIELDS[k].some((f) => dirtyKeys.includes(f));
  // Past events need nothing more; only what's still useful is marked to fill.
  const toFill = (filled: boolean) => (filled ? "done" : past ? "optional" : "todo") as Step["status"];

  const steps: Step<StepKey>[] = [
    { key: "basics", label: "Name & dates", status: saved.name && saved.start_date ? "done" : "todo", dirty: dirtyIn("basics") },
    {
      key: "signups",
      label: "Signups & fee",
      status: toFill(regOpen || !!saved.signup_deadline || !!saved.player_limit),
      note: [saved.fee ? `₱${saved.fee}` : "free", regOpen ? "open" : "closed"].join(" · "),
      dirty: dirtyIn("signups"),
    },
    {
      key: "page",
      label: "Event page",
      status: toFill(!!saved.description.trim()),
      note: saved.description.trim() ? [saved.format && "format", saved.image_url && "image", saved.standings_url && "standings"].filter(Boolean).join(" · ") || "description" : "no description",
      dirty: dirtyIn("page"),
    },
    { key: "publish", label: "Publish", status: isDraft ? "todo" : "done", note: isDraft ? "draft" : "published" },
    { key: "roster", label: "Roster", status: "info", note: "signups, approve, paid" },
  ];
  const [active, setActive] = useStep(steps);
  const next = nextStep(steps, active);
  const go = (k: StepKey) => {
    setActive(k);
    setMsg(null);
  };

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    setError(null);
    setMsg(null);
    try {
      const text = await fn();
      if (text) setMsg({ ok: true, text });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const save = (thenNext: boolean) =>
    run("save", async () => {
      await adminFetch("/api/admin/events", "PATCH", { event_id: event.event_id, ...payloadOf(form) });
      invalidateAdminEvents();
      if (thenNext && next) go(next.key);
      return "Saved.";
    });

  const patch = (key: string, body: Record<string, unknown>, message: string) =>
    run(key, async () => {
      await adminFetch("/api/admin/events", "PATCH", { event_id: event.event_id, ...body });
      invalidateAdminEvents();
      return message;
    });

  const publish = (on: boolean) =>
    run("publish", async () => {
      await adminFetch(`/api/admin/events/${event.event_id}/${on ? "publish" : "unpublish"}`, "POST");
      invalidateAdminEvents();
      return on ? "Published. It's now on /events." : "Back to draft. Only admins can see it.";
    });

  const archive = () =>
    run("delete", async () => {
      await adminFetch("/api/admin/events", "DELETE", { event_id: event.event_id });
      invalidateAdminEvents();
      onDone(`${eventLabel(event)} deleted.`);
    });

  const actions = (
    <StepActions
      dirty={dirtyKeys.length > 0}
      busy={busy === "save"}
      blocker={blockerOf(form)}
      message={msg}
      next={next}
      onSave={(n) => void save(n)}
      onDiscard={() => setForm(saved)}
      onNext={() => next && go(next.key)}
    />
  );

  return (
    <Sheet
      open
      onClose={onClose}
      title={eventLabel(event)}
      subtitle={
        <span className="flex flex-wrap items-center gap-1.5">
          <Chip tone={isDraft ? "amber" : "emerald"}>{isDraft ? "draft" : "published"}</Chip>
          <Chip tone={regOpen ? "cyan" : "slate"}>{regOpen ? "signups open" : "signups closed"}</Chip>
        </span>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      <StepNav steps={steps} active={active} onSelect={go} />

      {active === "basics" && (
        <StepPanel title="Name & dates" actions={actions}>
          <BasicsFields form={form} set={set} />
        </StepPanel>
      )}

      {active === "signups" && (
        <StepPanel title="Signups & fee" intro="Players pay you directly; you mark them paid on the roster." actions={actions}>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 p-3">
            <span className="text-sm text-slate-300">
              Signups are <span className={regOpen ? "text-[#00C8DC]" : "text-white"}>{regOpen ? "open" : "closed"}</span>
            </span>
            <Button
              variant={regOpen ? "secondary" : "primary"}
              busy={busy === "reg"}
              disabled={!!busy}
              onClick={() => void patch("reg", { registration_status: regOpen ? "closed" : "open" }, regOpen ? "Signups closed." : "Signups open.")}
            >
              {regOpen ? "Close signups" : "Open signups"}
            </Button>
          </div>
          <Field label="Entry fee (₱)" optional hint="Empty means free.">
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
        </StepPanel>
      )}

      {active === "page" && (
        <StepPanel title="Event page" intro="What players read on the event page." actions={actions}>
          <Field label="Description">
            <textarea rows={4} value={form.description} onChange={(e) => set("description", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Format" optional hint="e.g. Round robin, 2 sets">
            <input value={form.format} onChange={(e) => set("format", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Image URL" optional>
            <input type="url" value={form.image_url} onChange={(e) => set("image_url", e.target.value)} className={inputCls} />
          </Field>
          <Field label="Standings page" optional hint="A hand-made page in public/, e.g. /duo_standings.html. Linked from the event cards and page.">
            <input value={form.standings_url} onChange={(e) => set("standings_url", e.target.value)} placeholder="/11.html" className={inputCls} />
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
        </StepPanel>
      )}

      {active === "publish" && (
        <StepPanel
          title="Publish"
          intro={isDraft ? "Drafts are only visible to admins. Publish when the details are right." : "Published: it's on /events."}
          actions={msg ? <span className={`mr-auto text-xs ${msg.ok ? "text-emerald-300" : "text-rose-300"}`}>{msg.text}</span> : undefined}
        >
          {isDraft && steps.some((s) => s.status === "todo" && s.key !== "publish") && (
            <Notice tone="warning">
              Still to fill: {steps.filter((s) => s.status === "todo" && s.key !== "publish").map((s) => s.label).join(", ")}. You can publish anyway.
            </Notice>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant={isDraft ? "primary" : "secondary"} busy={busy === "publish"} disabled={!!busy} onClick={() => void publish(isDraft)}>
              {isDraft ? "Publish" : "Unpublish"}
            </Button>
            {!isDraft && (
              <Link href={`/events/${event.event_id}`} target="_blank" className="inline-flex items-center gap-1 px-2 text-xs text-slate-400 hover:text-[#00C8DC]">
                Public page <ExternalLink className="h-3 w-3" />
              </Link>
            )}
          </div>
          <div className="border-t border-slate-800 pt-4">
            <ConfirmButton label="Delete event" confirmLabel="Delete it" busy={busy === "delete"} onConfirm={() => void archive()} />
            <p className="mt-1 text-[11px] text-slate-500">Only possible once every signup is declined or withdrawn.</p>
          </div>
        </StepPanel>
      )}

      {active === "roster" && <EventRoster event={event} />}

      {dirtyKeys.length > 0 && !steps.find((s) => s.key === active)?.dirty && (
        <p className="text-xs text-slate-500">
          Unsaved edits in {steps.filter((s) => s.dirty).map((s) => s.label).join(", ")}.
        </p>
      )}
    </Sheet>
  );
}
