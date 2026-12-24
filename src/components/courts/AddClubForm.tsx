"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ChevronDown } from "lucide-react";
import { ACCESS_OPTIONS, VENUE_TYPE_OPTIONS, parseCoordinates } from "@/lib/courts/inputs";
import { accessBadge, venueTypeLabel } from "@/lib/courts/explore";
import { venuePins } from "@/lib/courts/assemble";
import type { Venue } from "@/lib/courts/types";
import { findDuplicates, validateNewClub } from "@/lib/courts/wiki";
import { useAuthUser } from "@/lib/useAuthUser";
import { CourtsSignIn, courtsApi } from "./community";
import { EmailInstead, Honeypot, Labelled, LocationInput, ghostBtn, inputCls, primaryBtn, useElapsed } from "./wikiForm";

type Optional = { venue_type: string; access: string; city: string; province: string; opened: string; courts: string };
const EMPTY: Optional = { venue_type: "", access: "", city: "", province: "", opened: "", courts: "" };

/**
 * Add a club to the map (wiki): just a name and where it is. Everything else is folded
 * away and optional. Live at once for anyone signed in.
 */
export default function AddClubForm({ venues, onDone }: { venues: Venue[]; onDone: () => void }) {
  const { user, isLoading } = useAuthUser();
  if (isLoading) return <p className="text-sm text-[#8A9BBA]">Loading…</p>;
  if (!user) {
    return (
      <>
        <CourtsSignIn redirectTo="/courts?suggest=new" reason="Sign in to add a club: it shows on the map right away." />
        <EmailInstead subject="New padel club for the map" />
      </>
    );
  }
  return <AddClubFields venues={venues} onDone={onDone} />;
}

function AddClubFields({ venues, onDone }: { venues: Venue[]; onDone: () => void }) {
  const router = useRouter();
  const elapsed = useElapsed();
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [more, setMore] = useState(false);
  const [opt, setOpt] = useState<Optional>(EMPTY);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const coords = parseCoordinates(location);
  const at = coords && coords !== "invalid" ? coords : null;
  const candidates = useMemo(
    () => venues.map((v) => ({ venue_id: v.venue_id, name: v.name, aliases: v.aliases, pins: venuePins(v) })),
    [venues],
  );
  const dupes = name.trim().length >= 3 || at ? findDuplicates(name, at, candidates) : [];
  const set = (k: keyof Optional) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setOpt((o) => ({ ...o, [k]: e.target.value }));
  const ready = name.trim().length > 0 && !!at;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const form = { name, location, ...Object.fromEntries(Object.entries(opt).filter(([k, v]) => k !== "courts" && v.trim())) };
    const check = validateNewClub(form);
    if (!check.ok) {
      setErrors(check.errors);
      if (Object.keys(check.errors).some((k) => !["name", "location"].includes(k))) setMore(true);
      return;
    }
    setErrors({});
    setMsg(null);
    setBusy(true);
    const res = await courtsApi<{ venue_id?: string; ignored?: boolean }>("/api/courts/venues", "POST", {
      form, courts: Number(opt.courts) || 0, elapsed_ms: elapsed(), website,
    });
    if (!res.ok) {
      setErrors(res.errors);
      setMsg(res.error);
      setBusy(false);
      return;
    }
    onDone();
    if (res.data.venue_id) router.push(`/courts/${res.data.venue_id}`);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <p className="text-sm text-[#8A9BBA]">
        Just the name and where it is. It goes on the map right away, and you or anyone else can fill in the rest later.
      </p>
      <Labelled id="add-name" label="Club name" error={errors.name}>
        <input id="add-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={200}
          placeholder="e.g. Iloilo Padel Club" className={inputCls} aria-invalid={!!errors.name} />
      </Labelled>
      <LocationInput id="add-location" value={location} onChange={setLocation} error={errors.location} />

      {dupes.length > 0 && (
        <div className="rounded-xl border border-amber-400/25 bg-amber-400/5 px-3 py-2.5 text-xs text-[#C8D3E6]" role="status">
          <p className="font-bold text-white">Already on the map?</p>
          <ul className="mt-1 space-y-1">
            {dupes.map((d) => (
              <li key={d.venue_id}>
                <Link href={`/courts/${d.venue_id}`} onClick={onDone} className="inline-flex items-center gap-1 font-bold text-[#00C8DC] hover:text-white">
                  {d.name} <ArrowRight size={12} />
                </Link>{" "}
                <span className="text-[#687FA3]">
                  {d.reason === "nearby" ? `${d.meters} m from your pin` : d.meters != null ? `similar name, ${d.meters >= 1000 ? `${Math.round(d.meters / 1000)} km` : `${d.meters} m`} away` : "similar name"}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[#687FA3]">If it&apos;s one of these, open it and edit it instead. Otherwise, go ahead.</p>
        </div>
      )}

      <div className="rounded-xl border border-[#162032]">
        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more}
          className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-bold text-[#8A9BBA] hover:text-white">
          Add more details <span className="font-normal text-[#687FA3]">optional</span>
          <ChevronDown size={14} className={`ml-auto transition-transform ${more ? "rotate-180" : ""}`} />
        </button>
        {more && (
          <div className="grid grid-cols-1 gap-3 border-t border-[#162032] p-3 sm:grid-cols-2">
            <Labelled id="add-type" label="What is it" error={errors.venue_type}>
              <select id="add-type" value={opt.venue_type} onChange={set("venue_type")} className={inputCls}>
                <option value="">Not sure</option>
                {VENUE_TYPE_OPTIONS.map((t) => <option key={t} value={t}>{venueTypeLabel(t) ?? t}</option>)}
              </select>
            </Labelled>
            <Labelled id="add-access" label="Who can play" error={errors.access}>
              <select id="add-access" value={opt.access} onChange={set("access")} className={inputCls}>
                <option value="">Not sure</option>
                {ACCESS_OPTIONS.filter((a) => a !== "Unknown").map((a) => <option key={a} value={a}>{accessBadge(a) ?? "Anyone (public)"}</option>)}
              </select>
            </Labelled>
            <Labelled id="add-city" label="City" error={errors.city}>
              <input id="add-city" value={opt.city} onChange={set("city")} placeholder="e.g. Taguig" className={inputCls} />
            </Labelled>
            <Labelled id="add-province" label="Province" error={errors.province}>
              <input id="add-province" value={opt.province} onChange={set("province")} placeholder="e.g. Metro Manila" className={inputCls} />
            </Labelled>
            <Labelled id="add-courts" label="Number of courts">
              <input id="add-courts" type="number" inputMode="numeric" min={0} max={40} value={opt.courts} onChange={set("courts")} className={inputCls} />
            </Labelled>
            <Labelled id="add-opened" label="Opened" error={errors.opened} hint="2025, 2025-07 or 2025-07-14">
              <input id="add-opened" value={opt.opened} onChange={set("opened")} placeholder="2025-07" className={inputCls} />
            </Labelled>
          </div>
        )}
      </div>

      <Honeypot value={website} onChange={setWebsite} />
      {msg && <p role="alert" className="text-sm text-red-300">{msg}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !ready} className={primaryBtn}>
          {busy ? "Adding…" : "Add club"}
        </button>
        <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
        {!ready && <span className="text-[11px] text-[#687FA3]">Needs a name and a location.</span>}
      </div>
    </form>
  );
}
