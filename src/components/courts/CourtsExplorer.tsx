"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { Modal } from "@/components/Modal";
import { colorHex } from "@/lib/courts/colors";
import { formatExactDate } from "@/lib/courts/dates";
import { COVERS, SURFACE_COLORS, VENUE_STATUSES, type CourtsData, type Venue, type VenueStatus } from "@/lib/courts/types";
import CourtsMap, { LEGEND_SIZES } from "./CourtsMap";
import VenueList from "./VenueList";
import VenueCard from "./VenueCard";
import SuggestEditForm from "./SuggestEditForm";
import { MarkerShape } from "./VenueMarker";

const selectCls =
  "w-full cursor-pointer rounded-lg border border-[#22304a] bg-[#0B111C] px-2.5 py-2 text-xs text-white focus:border-[#00C8DC]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40";
const filterLabel = "mb-1 block text-[10px] font-bold uppercase tracking-[0.15em] text-[#687FA3]";

function matches(v: Venue, f: { region: string; status: string; cover: string; color: string; q: string }): boolean {
  if (f.region && v.region !== f.region) return false;
  if (f.status && v.status !== f.status) return false;
  if (f.cover && !v.courts.some((c) => (c.cover ?? "Unknown") === f.cover)) return false;
  if (f.color === "Unknown" && !v.colors.some((c) => c.color === null)) return false;
  if (f.color && f.color !== "Unknown" && !v.colors.some((c) => c.color === f.color)) return false;
  if (f.q) {
    const hay = [v.name, ...v.aliases, ...v.pastNames.map((n) => n.name), v.city, v.province, v.region, v.operator]
      .filter(Boolean).join(" ").toLowerCase();
    if (!f.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  return true;
}

function Stat({ value, label, sub }: { value: number | string; label: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-[#22304a] bg-[#0B111C] px-4 py-3">
      <div className="text-2xl font-black tabular-nums text-white">{value}</div>
      <div className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#687FA3]">{label}</div>
      {sub && <div className="mt-0.5 text-xs text-[#8A9BBA]">{sub}</div>}
    </div>
  );
}

/** URL-aware version: filters, selected venue and view live in the query string. */
export default function CourtsExplorer({ data }: { data: CourtsData }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const p = new URLSearchParams(searchParams.toString());
      for (const [k, val] of Object.entries(patch)) {
        if (val) p.set(k, val);
        else p.delete(k);
      }
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname, searchParams],
  );
  return <CourtsExplorerView data={data} searchParams={searchParams} setParams={setParams} />;
}

const EMPTY_PARAMS = new URLSearchParams();
const noop = () => {};
/**
 * Server-rendered fallback with no filters applied. Identical markup to the interactive
 * version for a plain /courts URL, so the totals and list are in the HTML (fast on slow
 * connections, readable without JS) and nothing jumps when the URL-aware version takes over.
 */
export function CourtsExplorerStatic({ data }: { data: CourtsData }) {
  return <CourtsExplorerView data={data} searchParams={EMPTY_PARAMS} setParams={noop} />;
}

function CourtsExplorerView({
  data,
  searchParams,
  setParams,
}: {
  data: CourtsData;
  searchParams: Pick<URLSearchParams, "get">;
  setParams: (patch: Record<string, string | null>) => void;
}) {

  const f = {
    region: searchParams.get("region") ?? "",
    status: searchParams.get("status") ?? "",
    cover: searchParams.get("cover") ?? "",
    color: searchParams.get("color") ?? "",
    q: searchParams.get("q") ?? "",
  };
  const selectedId = searchParams.get("venue");
  const suggest = searchParams.get("suggest"); // venue_id, or "new"
  const { venues, totals, asOf } = data;
  const view = searchParams.get("view") ?? (totals.withLocation === 0 ? "list" : "map");

  const filtered = useMemo(() => venues.filter((v) => matches(v, f)), // eslint-disable-next-line react-hooks/exhaustive-deps
    [venues, f.region, f.status, f.cover, f.color, f.q]);
  const regions = useMemo(() => [...new Set(venues.map((v) => v.region).filter((r): r is string => !!r))].sort(), [venues]);
  const presentColors = useMemo(() => {
    const s = new Set(venues.flatMap((v) => v.colors.map((c) => c.color)));
    return [...SURFACE_COLORS.filter((c) => s.has(c)), ...(s.has(null) ? (["Unknown"] as const) : [])];
  }, [venues]);
  const filtering = Object.values(f).some(Boolean);
  const selected = venues.find((v) => v.venue_id === selectedId) ?? null;
  const suggestVenue = suggest && suggest !== "new" ? venues.find((v) => v.venue_id === suggest) ?? null : null;
  const select = (id: string) => setParams({ venue: id, suggest: null });

  if (data.error) {
    return (
      <div role="alert" className="rounded-xl border border-[#22304a] p-8 text-center">
        <p className="text-sm font-semibold text-white">We couldn&apos;t load the court data right now.</p>
        <p className="mt-1 text-xs text-[#8A9BBA]">Please try again in a minute.</p>
        <a href="/courts" className="mt-4 inline-block rounded-full border border-[#22304a] px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-white hover:border-[#00C8DC]/50">Retry</a>
      </div>
    );
  }

  const unconfirmed = totals.venuesByStatus.Unconfirmed + totals.venuesByStatus.Planned;
  return (
    <>
      {/* Headline totals, calculated from the data */}
      <section aria-label="Totals" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={totals.venuesByStatus.Open} label="Open venues" sub={`${totals.venues} recorded in all`} />
        <Stat value={totals.courtsOpen} label="Open courts" sub={`${totals.courtsRecorded} recorded in all`} />
        <Stat value={unconfirmed} label="Unconfirmed" sub="venues we can't verify yet" />
        <Stat value={totals.venuesByStatus.Closed} label="Closed" sub="venues" />
      </section>
      <p className="mt-2 text-xs text-[#687FA3]">
        As of {formatExactDate(asOf) ?? "—"} · {totals.regions} regions · {totals.withLocation} of {totals.venues} venues mapped so far
      </p>

      {/* Filters */}
      <section aria-label="Filters" className="mt-6 rounded-xl border border-[#22304a] bg-[#0B111C]/60 p-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="col-span-2 sm:col-span-3 lg:col-span-1">
            <label htmlFor="courts-q" className={filterLabel}>Search</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#687FA3]" aria-hidden="true" />
              <input
                id="courts-q" type="search" defaultValue={f.q} placeholder="Club, city…"
                onChange={(e) => setParams({ q: e.target.value.trim() || null })}
                className={`${selectCls} cursor-text pl-8`}
              />
            </div>
          </div>
          <div>
            <label htmlFor="courts-region" className={filterLabel}>Region</label>
            <select id="courts-region" value={f.region} onChange={(e) => setParams({ region: e.target.value || null })} className={selectCls}>
              <option value="">All regions</option>
              {regions.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="courts-status" className={filterLabel}>Status</label>
            <select id="courts-status" value={f.status} onChange={(e) => setParams({ status: e.target.value || null })} className={selectCls}>
              <option value="">Any status</option>
              {VENUE_STATUSES.filter((s) => totals.venuesByStatus[s] > 0).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="courts-cover" className={filterLabel}>Cover</label>
            <select id="courts-cover" value={f.cover} onChange={(e) => setParams({ cover: e.target.value || null })} className={selectCls}>
              <option value="">Any cover</option>
              {COVERS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="courts-color" className={filterLabel}>Court colour</label>
            <select id="courts-color" value={f.color} onChange={(e) => setParams({ color: e.target.value || null })} className={selectCls}>
              <option value="">Any colour</option>
              {presentColors.map((c) => <option key={c} value={c}>{c === "Unknown" ? "Not recorded" : c}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-[#8A9BBA]" aria-live="polite">
          <span>Showing {filtered.length} of {venues.length} venues</span>
          {filtering && (
            <button type="button" onClick={() => setParams({ region: null, status: null, cover: null, color: null, q: null })}
              className="font-bold uppercase tracking-[0.15em] text-[#00C8DC] hover:text-white">
              Clear filters
            </button>
          )}
        </div>
      </section>

      {/* Mobile view switch */}
      <div className="mt-4 flex rounded-full border border-[#22304a] p-1 text-xs font-bold uppercase tracking-[0.15em] lg:hidden" role="tablist" aria-label="View">
        {(["map", "list"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={view === k}
            onClick={() => setParams({ view: k })}
            className={`flex-1 rounded-full py-2 transition-colors ${view === k ? "bg-[#00C8DC] text-[#0E1523]" : "text-[#8A9BBA] hover:text-white"}`}>
            {k === "map" ? "Map" : `List (${filtered.length})`}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:items-start">
        <section aria-label="Map" className={`${view === "map" ? "block" : "hidden"} lg:sticky lg:top-20 lg:block`}>
          <CourtsMap venues={filtered} totalVenues={venues.length} selectedId={selectedId} onSelect={select} />
          <Legend colors={presentColors} />
        </section>
        <section aria-label="Venue list" className={`${view === "list" ? "block" : "hidden"} lg:block`}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-[#8A9BBA]">Venues</h2>
            <button type="button" onClick={() => setParams({ suggest: "new", venue: null })}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#22304a] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.15em] text-white transition-colors hover:border-[#00C8DC]/50 hover:text-[#00C8DC]">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add a missing club
            </button>
          </div>
          <VenueList venues={filtered} selectedId={selectedId} onSelect={select} />
        </section>
      </div>

      <Modal isOpen={!!selected && !suggest} onClose={() => setParams({ venue: null })} title={selected?.name ?? ""} maxWidth="lg">
        {selected && <VenueCard venue={selected} onSuggest={() => setParams({ suggest: selected.venue_id })} />}
      </Modal>
      <Modal
        isOpen={suggest === "new" || !!suggestVenue}
        onClose={() => setParams({ suggest: null })}
        title={suggest === "new" ? "Add a missing club" : "Suggest an edit"}
        maxWidth="lg"
      >
        <SuggestEditForm
          key={suggest ?? ""}
          venueId={suggestVenue?.venue_id ?? null}
          venueName={suggestVenue?.name ?? null}
          onDone={() => setParams({ suggest: null })}
        />
      </Modal>
    </>
  );
}

function Legend({ colors }: { colors: readonly string[] }) {
  const sw = (status: VenueStatus) => (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <MarkerShape cx={8} cy={8} r={6} colors={[{ color: null, count: 1 }]} status={status} strokeScale={0.8} />
    </svg>
  );
  return (
    <div className="mt-3 flex flex-wrap gap-x-6 gap-y-3 text-xs text-[#8A9BBA]" aria-label="Legend">
      <div className="flex items-center gap-2">
        <span className="font-bold uppercase tracking-[0.12em] text-[#687FA3]">Size</span>
        {LEGEND_SIZES.map((s) => (
          <span key={s.courts} className="inline-flex items-center gap-1">
            <svg width={s.r * 2 + 2} height={s.r * 2 + 2} aria-hidden="true">
              <circle cx={s.r + 1} cy={s.r + 1} r={s.r} fill="none" stroke="#8A9BBA" />
            </svg>
            {s.courts}
          </span>
        ))}
        <span>courts</span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1">{sw("Open")} Open</span>
        <span className="inline-flex items-center gap-1">{sw("Unconfirmed")} Unconfirmed</span>
        <span className="inline-flex items-center gap-1">{sw("Closed")} Closed</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {colors.map((c) => (
          <span key={c} className="inline-flex items-center gap-1">
            <span className="inline-block h-2.5 w-2.5 rounded-full border border-white/20" style={{ background: colorHex(c === "Unknown" ? null : (c as never)) }} />
            {c === "Unknown" ? "Colour not recorded" : c}
          </span>
        ))}
      </div>
    </div>
  );
}
