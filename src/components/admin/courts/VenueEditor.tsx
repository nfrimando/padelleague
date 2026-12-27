"use client";

import { useMemo, useState, type ReactNode } from "react";
import { BadgeCheck, Check, ExternalLink } from "lucide-react";
import {
  ACCESS_OPTIONS, VENUE_TYPE_OPTIONS, isHomeVenueType, parseCoordinates, parsePartialDate, slugify, venueToForm, type VenueForm,
} from "@/lib/courts/inputs";
import { accessBadge, venueTypeLabel } from "@/lib/courts/explore";

const HOME_NOTE =
  "Homes, rentals and residential courts keep only an approximate pin (about 1 km), with no Google place or booking link. The database rounds it on save.";
import { formatPartialDate } from "@/lib/courts/dates";
import { VENUE_STATUSES } from "@/lib/courts/types";
import { StepActions, StepNav, StepPanel, nextStep, useStep } from "../steps";
import { Button, Chip, Field, MoreOptions, Notice, Segmented, inputCls } from "../ui";
import { AdminApiError, courtsAdmin, type CourtsAdminData } from "./api";
import { VENUE_STEP_FIELDS, venueSteps, type VenueStepKey } from "./venueChecklist";
import { CourtsFollowDialog, followProposal, type FollowProposal } from "./CourtsFollowDialog";
import { VenueCourtsStep, toCourtRow } from "./VenueCourtsStep";
import { DeleteVenue, HistoryEditor } from "./VenueHistory";
import { VenuePhotosStep } from "./VenuePhotosStep";

type FormState = Required<VenueForm>;
type Saver = (venueId: string | null) => Promise<void>;

function today(): string {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Field with its server error (if any) shown in place of the hint. */
function F({ label, error, hint, optional, children }: { label: string; error?: string; hint?: ReactNode; optional?: boolean; children: ReactNode }) {
  return (
    <Field label={label} optional={optional} hint={error ? <span className="text-rose-400">{error}</span> : hint}>
      {children}
    </Field>
  );
}

/**
 * A venue, one category at a time: Basics · Location · Photos · Courts · Dates & history ·
 * Club & sites · Sources & notes. Each category saves on its own; the menu shows what's missing.
 */
export default function VenueEditor({
  venueId,
  data,
  onSaved,
  onDeleted,
}: {
  venueId: string | null;
  data: CourtsAdminData;
  onSaved: Saver;
  onDeleted: () => Promise<void>;
}) {
  if (!venueId) return <NewVenueForm data={data} onSaved={onSaved} />;
  const venue = data.venues.find((v) => v.venue_id === venueId);
  if (!venue) return <p className="text-sm text-slate-400">Venue not found.</p>;
  return <VenueSteps venueId={venueId} data={data} onSaved={onSaved} onDeleted={onDeleted} />;
}

/** The minimum to put a club on the list: its name. A Maps link and a court count are optional. */
function NewVenueForm({ data, onSaved }: { data: CourtsAdminData; onSaved: Saver }) {
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [courts, setCourts] = useState("");
  const [id, setId] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const coords = parseCoordinates(location);
  const duplicate = name.trim() && data.venues.find((v) => v.name.toLowerCase() === name.trim().toLowerCase());

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await courtsAdmin<{ venue_id: string }>("/venues", "POST", {
        venue_id: id.trim() || undefined,
        form: { name: name.trim(), ...(location.trim() ? { location } : {}) },
        courts: Number(courts) || 0,
      });
      await onSaved(res.venue_id);
    } catch (e) {
      if (e instanceof AdminApiError) setErrors(e.errors);
      setError(e instanceof Error ? e.message : "Couldn't create it.");
      setBusy(false);
    }
  }

  return (
    <StepPanel
      title="New venue"
      intro="Just the name to start. You'll fill in the rest (photos, courts, details) one category at a time next."
      actions={
        <Button variant="primary" busy={busy} disabled={!name.trim()} onClick={() => void create()}>
          Create venue
        </Button>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      <F label="Name" error={errors.name} hint={duplicate ? <span className="text-amber-300">“{duplicate.name}” already exists.</span> : undefined}>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Iloilo Padel Club" className={inputCls} />
      </F>
      <F label="Google Maps link" optional error={errors.location}
        hint={location.trim() && (coords === "invalid" || !coords) ? "Can't read coordinates. Use the full address-bar link or “lat, lng”." : "Puts it on the map. You can add it later."}>
        <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="https://www.google.com/maps/place/…" className={inputCls} />
      </F>
      <F label="Number of courts" optional>
        <input type="number" inputMode="numeric" min={0} max={40} value={courts} onChange={(e) => setCourts(e.target.value)} className={`${inputCls} sm:w-32`} />
      </F>
      <MoreOptions label="Page address" summary={`/courts/${id.trim() || slugify(name) || "…"}`}>
        <F label="Id" error={errors.venue_id} hint="Permanent: it's the page URL. Lowercase letters, digits and hyphens.">
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder={slugify(name) || "auto from name"} className={`${inputCls} font-mono`} />
        </F>
      </MoreOptions>
    </StepPanel>
  );
}

function VenueSteps({ venueId, data, onSaved, onDeleted }: { venueId: string; data: CourtsAdminData; onSaved: Saver; onDeleted: () => Promise<void> }) {
  const venue = data.venues.find((v) => v.venue_id === venueId)!;
  const initial = useMemo(() => venueToForm(venue), [venue]);
  const [form, setForm] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // A status change that would move courts too waits here for the admin to confirm them.
  const [follow, setFollow] = useState<{ proposal: FollowProposal; thenNext: boolean } | null>(null);

  const changed = (Object.keys(form) as (keyof FormState)[]).filter((k) => form[k] !== initial[k]);
  const steps = venueSteps(venue, data).map((s) => ({ ...s, dirty: VENUE_STEP_FIELDS[s.key].some((k) => changed.includes(k as keyof FormState)) }));
  const [active, setActive] = useStep<VenueStepKey>(steps);
  const next = nextStep(steps, active);
  const go = (key: VenueStepKey) => {
    setActive(key);
    setMsg(null);
  };

  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const setValue = (k: keyof FormState, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const hasSites = data.venues.some((v) => v.parent_venue_id === venue.venue_id);
  const parentOptions = useMemo(
    () => data.venues.filter((v) => !v.parent_venue_id && v.venue_id !== venueId).sort((a, b) => a.name.localeCompare(b.name)),
    [data.venues, venueId],
  );
  const regions = useMemo(() => [...new Set(data.venues.map((v) => v.region).filter((r): r is string => !!r))].sort(), [data.venues]);
  const courtRows = data.courts.filter((c) => c.venue_id === venue.venue_id).map(toCourtRow);
  const photos = data.photos.filter((p) => p.venue_id === venue.venue_id);

  function save(thenNext: boolean) {
    const proposal = changed.includes("status") ? followProposal(initial.status, form.status, courtRows) : null;
    if (proposal) setFollow({ proposal, thenNext });
    else void commit(thenNext, {});
  }

  async function commit(thenNext: boolean, courtStatuses: Record<string, string>) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await courtsAdmin<{ courtsChanged?: number }>(`/venues/${venue.venue_id}`, "PATCH", {
        form: Object.fromEntries(changed.map((k) => [k, form[k]])),
        ...(Object.keys(courtStatuses).length ? { court_statuses: courtStatuses } : {}),
      });
      const moved = res.courtsChanged ?? 0;
      setFollow(null);
      setErrors({});
      setMsg({ ok: true, text: moved ? `Saved, and ${moved} court${moved === 1 ? "" : "s"} updated.` : "Saved." });
      await onSaved(venue.venue_id);
      if (thenNext && next) go(next.key);
    } catch (e) {
      setFollow(null);
      if (e instanceof AdminApiError) setErrors(e.errors);
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Save failed." });
    } finally {
      setBusy(false);
    }
  }

  const formActions = (
    <StepActions
      dirty={changed.length > 0}
      busy={busy}
      blocker={!form.name.trim() ? "The name can't be empty." : null}
      message={msg}
      next={next}
      onSave={save}
      onDiscard={() => { setForm(initial); setErrors({}); }}
      onNext={() => next && go(next.key)}
      saveLabel={changed.length > 1 ? `Save ${changed.length} changes` : "Save"}
    />
  );
  const dateHint = (k: "opened" | "closed" | "last_checked") => {
    const p = parsePartialDate(form[k]);
    if (!form[k].trim()) return "Unknown";
    if (p === "invalid" || !p) return "Use 2025, 2025-07, 2025-07-14 or by 2025-07-14";
    return `Shown as “${formatPartialDate(p.date, p.precision)}”`;
  };
  const coords = parseCoordinates(form.location);
  const step = steps.find((s) => s.key === active)!;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-bold text-white">{venue.name}</h3>
          <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono">{venue.venue_id}</span>
            {venue.parent_venue_id && <Chip>site</Chip>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <VerifyToggle venueId={venue.venue_id} verifiedAt={venue.verified_at ?? null} onChanged={() => onSaved(venue.venue_id)} />
          <a href={`/courts/${venue.venue_id}`} target="_blank" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-[#00C8DC]">
            Public page <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <StepNav steps={steps} active={active} onSelect={go} />

      {active === "basics" && (
        <StepPanel title="Basics" intro="What the club is and who can play there." actions={formActions}>
          <F label="Name" error={errors.name} hint={form.name !== initial.name ? "The old name is kept as a former name." : undefined}>
            <input value={form.name} onChange={set("name")} className={inputCls} />
          </F>
          <F label="Status" error={errors.status}>
            <Segmented ariaLabel="Status" value={form.status} options={VENUE_STATUSES.map((s) => ({ value: s, label: s }))} onChange={(v) => setValue("status", v)} />
          </F>
          <F label="Who can play" error={errors.access}>
            <Segmented ariaLabel="Access" value={form.access} options={ACCESS_OPTIONS.map((s) => ({ value: s, label: accessBadge(s) ?? s }))} onChange={(v) => setValue("access", v)} />
          </F>
          <F label="Type" error={errors.venue_type}>
            <Segmented ariaLabel="Venue type" value={form.venue_type} options={VENUE_TYPE_OPTIONS.map((s) => ({ value: s, label: venueTypeLabel(s) ?? s }))} onChange={(v) => setValue("venue_type", v)} />
          </F>
          {isHomeVenueType(form.venue_type) && <Notice tone="info">{HOME_NOTE}</Notice>}
        </StepPanel>
      )}

      {active === "location" && (
        <StepPanel title="Location" intro="Paste the club's Google Maps link to put it on the map." actions={formActions}>
          {isHomeVenueType(form.venue_type) && <Notice tone="warning">{HOME_NOTE}</Notice>}
          <F label="Google Maps link or “lat, lng”" error={errors.location}
            hint={!form.location.trim() ? (
              <span className="text-amber-300/90">No location: the venue isn&apos;t on the map.</span>
            ) : coords === "invalid" || !coords ? (
              <span className="text-rose-400">Can&apos;t read coordinates. Short links (maps.app.goo.gl) don&apos;t contain them: open the link, then copy the full address-bar URL, or right-click the pin and copy the numbers.</span>
            ) : (
              <span className="inline-flex flex-wrap items-center gap-2 text-emerald-400">
                <Check className="h-3.5 w-3.5" /> {coords.latitude}, {coords.longitude}
                <a href={`https://www.google.com/maps?q=${coords.latitude},${coords.longitude}`} target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-[#00C8DC]">check on Maps <ExternalLink className="h-3 w-3" /></a>
              </span>
            )}>
            <input value={form.location} onChange={set("location")} placeholder="https://www.google.com/maps/place/…" className={inputCls} />
          </F>
          <div className="flex flex-col gap-4 sm:grid sm:grid-cols-3">
            <F label="City" error={errors.city}><input value={form.city} onChange={set("city")} className={inputCls} /></F>
            <F label="Province" optional error={errors.province}><input value={form.province} onChange={set("province")} className={inputCls} /></F>
            <F label="Region" optional error={errors.region}>
              <input value={form.region} onChange={set("region")} list="venue-regions" className={inputCls} />
              <datalist id="venue-regions">{regions.map((o) => <option key={o} value={o} />)}</datalist>
            </F>
          </div>
        </StepPanel>
      )}

      {active === "photos" && (
        <StepPanel title="Photos" intro="The cover shows on the club's tile, map card and page. Recentre it so the courts stay in view."
          actions={next ? <Button onClick={() => go(next.key)}>Next: {next.label} →</Button> : undefined}>
          <VenuePhotosStep venueId={venue.venue_id} photos={photos} onChanged={() => onSaved(venue.venue_id)} />
        </StepPanel>
      )}

      {active === "courts" && (
        <StepPanel title="Courts" intro="How many courts, and what they're like. Set them all at once, then fix any that differ.">
          <VenueCourtsStep
            // Remount after a save so new courts pick up their ids.
            key={JSON.stringify(courtRows)}
            venueId={venue.venue_id}
            initial={courtRows}
            next={next}
            onNext={() => next && go(next.key)}
            onSaved={async (thenNext) => {
              await onSaved(venue.venue_id);
              if (thenNext && next) go(next.key);
            }}
          />
        </StepPanel>
      )}

      {active === "dates" && (
        <StepPanel title="Dates & history" intro="Partial dates are fine: 2025, 2025-07 or 2025-07-14." actions={formActions}>
          <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2">
            <F label="Opened" optional error={errors.opened} hint={dateHint("opened")}>
              <input value={form.opened} onChange={set("opened")} placeholder="2025-07" className={inputCls} />
            </F>
            <F label="Closed" optional error={errors.closed} hint={form.closed.trim() ? dateHint("closed") : "Blank while it's open"}>
              <input value={form.closed} onChange={set("closed")} className={inputCls} />
            </F>
          </div>
          <HistoryEditor venueId={venue.venue_id} rows={data.history.filter((h) => h.venue_id === venue.venue_id)} onSaved={() => onSaved(venue.venue_id)} />
        </StepPanel>
      )}

      {active === "club" && (
        <StepPanel title="Club & sites" intro="Who runs it, other names people use, and whether it's a second location of another club." actions={formActions}>
          <F label="Operator" optional error={errors.operator}><input value={form.operator} onChange={set("operator")} className={inputCls} /></F>
          <F label="Also known as" optional error={errors.aliases} hint="One per line. Match venue labels that should link here go here too.">
            <textarea rows={3} value={form.aliases} onChange={set("aliases")} className={inputCls} />
          </F>
          <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2">
            <F label="Site of" optional error={errors.parent_venue_id}
              hint={hasSites ? "This club has sites, so it can't be a site itself." : "A site keeps its own pin, courts and matches; the public page shows one club."}>
              <select value={form.parent_venue_id} onChange={set("parent_venue_id")} disabled={hasSites} className={inputCls}>
                <option value="">Its own club</option>
                {parentOptions.map((p) => <option key={p.venue_id} value={p.venue_id}>{p.name}</option>)}
              </select>
            </F>
            <F label="Site name" optional error={errors.site_label} hint="Shown when the club has more than one location.">
              <input value={form.site_label} onChange={set("site_label")} placeholder="e.g. Pavilion" maxLength={40} className={inputCls} />
            </F>
          </div>
        </StepPanel>
      )}

      {active === "admin" && (
        <StepPanel title="Sources & notes" intro="For admins only. None of this is shown on the site." actions={formActions}>
          <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2">
            <F label="Source 1" optional error={errors.source_1}><input value={form.source_1} onChange={set("source_1")} placeholder="https://…" className={inputCls} /></F>
            <F label="Source 2" optional error={errors.source_2}><input value={form.source_2} onChange={set("source_2")} placeholder="https://…" className={inputCls} /></F>
            <F label="Last checked" optional error={errors.last_checked}
              hint={<button type="button" onClick={() => setValue("last_checked", today())} className="text-[#00C8DC] hover:underline">Set to today</button>}>
              <input value={form.last_checked} onChange={set("last_checked")} placeholder="2026-12-24" className={inputCls} />
            </F>
            <F label="Booking link" optional error={errors.booking_url} hint="Stored only; the site doesn't show booking.">
              <input value={form.booking_url} onChange={set("booking_url")} className={inputCls} />
            </F>
            <F label="Google place id" optional error={errors.google_place_id}><input value={form.google_place_id} onChange={set("google_place_id")} className={inputCls} /></F>
          </div>
          <F label="Internal notes" optional error={errors.notes}><textarea rows={3} value={form.notes} onChange={set("notes")} className={inputCls} /></F>
          <DeleteVenue
            venueId={venue.venue_id}
            name={venue.name}
            courts={courtRows.length}
            photos={photos.length}
            hasSites={hasSites}
            onDeleted={onDeleted}
          />
        </StepPanel>
      )}

      {follow && (
        <CourtsFollowDialog
          proposal={follow.proposal}
          busy={busy}
          onConfirm={(statuses) => void commit(follow.thenNext, statuses)}
          onKeepCourts={() => void commit(follow.thenNext, {})}
          onCancel={() => setFollow(null)}
        />
      )}

      {changed.length > 0 && !step.dirty && (
        <p className="text-xs text-slate-500">
          Unsaved edits in {steps.filter((s) => s.dirty).map((s) => s.label).join(", ")}. They&apos;re kept while you switch.
        </p>
      )}
    </div>
  );
}

/**
 * Verified = an admin checked the club. It gets a badge and is locked for community edits
 * (people email instead). Admins can still edit it here.
 */
function VerifyToggle({ venueId, verifiedAt, onChanged }: { venueId: string; verifiedAt: string | null; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      await courtsAdmin(`/venues/${venueId}`, "PATCH", { verified: !verifiedAt });
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        variant={verifiedAt ? "secondary" : "ghost"}
        busy={busy}
        onClick={() => void toggle()}
        aria-pressed={!!verifiedAt}
        title={verifiedAt ? "Verified: locked for community edits. Click to unlock." : "Mark as checked: adds the badge and locks community edits."}
        className={verifiedAt ? "!text-[#7FE7F2]" : ""}
      >
        <BadgeCheck className="h-3.5 w-3.5" /> {verifiedAt ? "Verified" : "Verify"}
      </Button>
      {error && <span className="text-xs text-rose-400">{error}</span>}
    </span>
  );
}
