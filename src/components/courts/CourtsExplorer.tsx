"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, List, Map as MapIcon, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { Modal } from "@/components/Modal";
import {
  COURTS_SORT_OPTIONS,
  DEFAULT_COURTS_SORT,
  activeCourtsFilterCount,
  parseCourtsFilter,
  parseCourtsSort,
  sortVenues,
  venueMatches,
  venueTypeKey,
  venueTypeLabel,
  type CourtsFilter,
} from "@/lib/courts/explore";
import { VENUE_TYPE_OPTIONS } from "@/lib/courts/inputs";
import { COVERS, SURFACE_COLORS, VENUE_STATUSES, type CourtsData } from "@/lib/courts/types";
import { replaceParams } from "@/lib/urlParams";
import CourtsMap, { type MapSelection } from "./CourtsMap";
import CourtsPassport from "./CourtsPassport";
import { clubIdIndex } from "@/lib/courts/assemble";
import AddClubForm from "./AddClubForm";
import VenueTile from "./VenueTile";

const selectCls =
  "w-full cursor-pointer rounded-lg border border-[#22304a] bg-[#0B111C] px-2.5 py-2 text-xs text-white focus:border-[#00C8DC]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40";
const filterLabel = "mb-1 block text-[10px] font-bold uppercase tracking-[0.15em] text-[#687FA3]";
const pillBtn =
  "h-10 shrink-0 items-center gap-2 rounded-full border bg-[#162032] px-3.5 text-xs font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60";

type Params = Pick<URLSearchParams, "get" | "toString">;
type SetParams = (patch: Record<string, string | null>) => void;

/** URL-aware version: filters, sort, view and the add-club modal live in the query string. */
export default function CourtsExplorer({ data }: { data: CourtsData }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Old shared links (/courts?venue=x) open the venue's own page.
  const legacyVenue = searchParams.get("venue");
  useEffect(() => {
    if (legacyVenue && data.venues.some((v) => v.venue_id === legacyVenue || v.sites.some((x) => x.venue_id === legacyVenue))) {
      router.replace(`/courts/${legacyVenue}`);
    }
  }, [legacyVenue, data.venues, router]);

  const setParams: SetParams = (patch) => replaceParams(searchParams, patch);
  return <CourtsExplorerView data={data} params={searchParams} setParams={setParams} interactive />;
}

const EMPTY_PARAMS = new URLSearchParams();
const noop = () => {};
/**
 * Server-rendered fallback with no filters applied: same markup as the interactive
 * version for a plain /courts URL, so the list is in the HTML and nothing jumps.
 */
export function CourtsExplorerStatic({ data }: { data: CourtsData }) {
  return <CourtsExplorerView data={data} params={EMPTY_PARAMS} setParams={noop} interactive={false} />;
}

function CourtsExplorerView({
  data,
  params,
  setParams,
  interactive,
}: {
  data: CourtsData;
  params: Params;
  setParams: SetParams;
  interactive: boolean;
}) {
  const { venues, totals } = data;
  const filter = parseCourtsFilter(params);
  const sort = parseCourtsSort(params);
  const addingClub = params.get("suggest") === "new";
  const hasMap = totals.withLocation > 0;
  const view = hasMap && params.get("view") !== "list" ? "map" : "list";
  const [filtersOpen, setFiltersOpen] = useState(false);
  // On phones an open search takes the whole toolbar row; the other buttons come back on close.
  const [searchOpen, setSearchOpen] = useState(() => filter.q.length > 0);
  const hideOnPhone = searchOpen ? "hidden sm:flex" : "flex";

  // The club open on the map lives in the URL (?club=&site=), so it can be shared.
  const clubParam = params.get("club");
  const siteParam = params.get("site");
  const selection: MapSelection = useMemo(() => {
    const v = clubParam ? venues.find((x) => x.venue_id === clubParam) : undefined;
    if (!v) return null;
    const siteId = siteParam && v.sites.some((s) => s.venue_id === siteParam) ? siteParam : v.venue_id;
    return { venueId: v.venue_id, siteId };
  }, [clubParam, siteParam, venues]);
  const select = useCallback(
    (s: MapSelection) =>
      setParams({ club: s?.venueId ?? null, site: s && s.siteId !== s.venueId ? s.siteId : null }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [params.toString()],
  );
  const mapRef = useRef<HTMLElement>(null);
  // A tile focuses its club on the map (switching from the list view if needed); the map
  // card is where the club page link lives.
  const showOnMap = (venueId: string) => {
    setParams({ view: null, club: venueId, site: null });
    // On phones the map sits above the list; wait a frame in case the map just mounted.
    requestAnimationFrame(() => mapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const filterKey = JSON.stringify(filter);
  const passport = useMemo(
    () => ({
      names: new Map(venues.map((v) => [v.venue_id, v.name])),
      clubOf: clubIdIndex(venues),
      leagueClubs: venues.filter((v) => (v.league?.matches ?? 0) > 0).length,
    }),
    [venues],
  );

  const shown = useMemo(
    () => sortVenues(venues.filter((v) => venueMatches(v, filter)), sort),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [venues, filterKey, sort],
  );
  const regions = useMemo(
    () => [...new Set(venues.map((v) => v.region).filter((r): r is string => !!r))].sort(),
    [venues],
  );
  const presentColors = useMemo(() => {
    const s = new Set(venues.flatMap((v) => v.colors.map((c) => c.color)));
    return [...SURFACE_COLORS.filter((c) => s.has(c)), ...(s.has(null) ? (["Unknown"] as const) : [])];
  }, [venues]);

  const presentTypes = useMemo(() => {
    const s = new Set(venues.map((v) => venueTypeKey(v.venue_type)));
    return VENUE_TYPE_OPTIONS.filter((t) => s.has(t));
  }, [venues]);

  const panelCount = activeCourtsFilterCount(filter) + (sort !== DEFAULT_COURTS_SORT ? 1 : 0);
  const setFilter = (patch: Partial<CourtsFilter>) =>
    setParams(Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v || null])));
  const clearAll = () => setParams({ region: null, status: null, type: null, cover: null, color: null, verified: null, q: null, sort: null });

  if (data.error) {
    return (
      <div role="alert" className="rounded-xl border border-[#22304a] p-8 text-center">
        <p className="text-sm font-semibold text-white">We couldn&apos;t load the court data right now.</p>
        <p className="mt-1 text-xs text-[#8A9BBA]">Please try again in a minute.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 inline-block rounded-full border border-[#22304a] px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-white hover:border-[#00C8DC]/50">Retry</button>
      </div>
    );
  }

  type Chip = { key: string; label: string };
  const chips: Chip[] = [];
  if (filter.region) chips.push({ key: "region", label: filter.region });
  if (filter.status) chips.push({ key: "status", label: filter.status });
  if (filter.type) chips.push({ key: "type", label: venueTypeLabel(filter.type) ?? filter.type });
  if (filter.cover) chips.push({ key: "cover", label: filter.cover });
  if (filter.verified) chips.push({ key: "verified", label: filter.verified === "1" ? "Verified" : "Not verified yet" });
  if (filter.color) chips.push({ key: "color", label: filter.color === "Unknown" ? "Colour not recorded" : `${filter.color} courts` });
  if (sort !== DEFAULT_COURTS_SORT) {
    chips.push({ key: "sort", label: `Sort: ${COURTS_SORT_OPTIONS.find((o) => o.key === sort)?.label ?? sort}` });
  }

  return (
    <>
      <div className="mb-3 empty:mb-0">
        <CourtsPassport {...passport} variant="slim" />
      </div>

      {/* Toolbar: search, filters (collapsed by default), view, add a club */}
      <div className="flex items-center gap-2">
        <SearchPill value={filter.q} onChange={(q) => setFilter({ q })} disabled={!interactive} open={searchOpen} onOpenChange={setSearchOpen} />
        <button
          type="button"
          onClick={() => setFiltersOpen((o) => !o)}
          aria-expanded={filtersOpen}
          aria-controls="courts-filters"
          aria-label={panelCount > 0 ? `Filters (${panelCount} active)` : "Filters"}
          className={`${pillBtn} ${hideOnPhone} ${
            panelCount > 0
              ? "border-[#00C8DC]/40 text-[#00C8DC]"
              : "border-[#687FA3]/20 text-[#687FA3] hover:border-[#00C8DC]/40 hover:text-white"
          }`}
        >
          <SlidersHorizontal size={14} />
          <span className="hidden sm:inline">Filter</span>
          {panelCount > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#00C8DC] px-1.5 text-[10px] font-black text-[#0E1523]">
              {panelCount}
            </span>
          )}
          <ChevronDown size={14} className={`transition-transform ${filtersOpen ? "rotate-180" : ""}`} />
        </button>

        <div className={`ml-auto items-center gap-2 ${hideOnPhone}`}>
          {hasMap && (
            <div className="flex h-10 rounded-full border border-[#687FA3]/20 bg-[#162032] p-1" role="group" aria-label="View">
              {(["map", "list"] as const).map((k) => {
                const Icon = k === "map" ? MapIcon : List;
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={view === k}
                    aria-label={k === "map" ? "Map view" : "List view"}
                    onClick={() => setParams({ view: k === "map" ? null : "list" })}
                    className={`flex items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-colors ${
                      view === k ? "bg-[#00C8DC] text-[#0E1523]" : "text-[#687FA3] hover:text-white"
                    }`}
                  >
                    <Icon size={14} />
                    <span className="hidden sm:inline">{k === "map" ? "Map" : "List"}</span>
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            onClick={() => setParams({ suggest: "new" })}
            aria-label="Add a club"
            title="Anyone signed in can add a club"
            className={`${pillBtn} flex border-[#00C8DC]/40 bg-[#00C8DC]/10 text-[#00C8DC] hover:border-white hover:text-white`}
          >
            <Plus size={14} />
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Add a club</span>
          </button>
        </div>
      </div>

      {/* Collapsible filter panel */}
      <div
        id="courts-filters"
        hidden={!filtersOpen}
        className="mt-3 rounded-2xl border border-[#687FA3]/15 bg-[#121b2c] p-4 motion-safe:animate-card-in"
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <div>
            <label htmlFor="courts-sort" className={filterLabel}>Sort</label>
            <select id="courts-sort" value={sort} onChange={(e) => setParams({ sort: e.target.value === DEFAULT_COURTS_SORT ? null : e.target.value })} className={selectCls}>
              {COURTS_SORT_OPTIONS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="courts-region" className={filterLabel}>Region</label>
            <select id="courts-region" value={filter.region} onChange={(e) => setFilter({ region: e.target.value })} className={selectCls}>
              <option value="">All regions</option>
              {regions.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="courts-status" className={filterLabel}>Status</label>
            <select id="courts-status" value={filter.status} onChange={(e) => setFilter({ status: e.target.value })} className={selectCls}>
              <option value="">Any status</option>
              {VENUE_STATUSES.filter((s) => totals.venuesByStatus[s] > 0).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="courts-type" className={filterLabel}>Type</label>
            <select id="courts-type" value={filter.type} onChange={(e) => setFilter({ type: e.target.value })} className={selectCls}>
              <option value="">Any type</option>
              {presentTypes.map((t) => <option key={t} value={t}>{venueTypeLabel(t)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="courts-cover" className={filterLabel}>Cover</label>
            <select id="courts-cover" value={filter.cover} onChange={(e) => setFilter({ cover: e.target.value })} className={selectCls}>
              <option value="">Any cover</option>
              {COVERS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="courts-color" className={filterLabel}>Court colour</label>
            <select id="courts-color" value={filter.color} onChange={(e) => setFilter({ color: e.target.value })} className={selectCls}>
              <option value="">Any colour</option>
              {presentColors.map((c) => <option key={c} value={c}>{c === "Unknown" ? "Not recorded" : c}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="courts-verified" className={filterLabel}>Verified</label>
            <select id="courts-verified" value={filter.verified} onChange={(e) => setFilter({ verified: e.target.value })} className={selectCls}>
              <option value="">Any</option>
              <option value="1">Verified</option>
              <option value="0">Not verified yet</option>
            </select>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between">
          <button type="button" onClick={clearAll} disabled={panelCount === 0 && !filter.q}
            className="text-xs font-bold text-[#687FA3] transition-colors hover:text-white disabled:cursor-not-allowed disabled:opacity-40">
            Clear all
          </button>
          <button type="button" onClick={() => setFiltersOpen(false)}
            className="rounded-full bg-[#00C8DC] px-4 py-1.5 text-xs font-black uppercase tracking-widest text-[#0E1523] transition-colors hover:bg-white">
            Done
          </button>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c.key} type="button" onClick={() => setParams({ [c.key]: null })} aria-label={`Remove filter ${c.label}`}
              className="flex items-center gap-1.5 rounded-full border border-[#00C8DC]/30 bg-[#00C8DC]/10 py-1 pl-3 pr-2 text-xs font-bold text-[#00C8DC] transition-colors hover:bg-[#00C8DC]/20">
              {c.label}
              <X size={12} />
            </button>
          ))}
        </div>
      )}

      <p className="mt-3 text-xs text-[#687FA3]" aria-live="polite">
        {shown.length === venues.length ? `${venues.length} venues` : `${shown.length} of ${venues.length} venues`}
      </p>

      <div className={`mt-3 ${view === "map" ? "flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start" : ""}`}>
        {view === "map" && (
          <section ref={mapRef} aria-label="Map" className="scroll-mt-20 lg:sticky lg:top-20">
            <CourtsMap venues={shown} selection={selection} onSelect={select} />
            <MapLegend />
          </section>
        )}
        <section aria-label="Venues">
          {shown.length === 0 ? (
            <p className="rounded-2xl border border-[#22304a] p-6 text-center text-sm text-[#8A9BBA]">No venues match these filters.</p>
          ) : (
            <ul className={`grid gap-3 ${view === "map" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"}`}>
              {shown.map((v, i) => (
                <li key={v.venue_id} className="flex">
                  <VenueTile
                    venue={v}
                    index={i}
                    selected={view === "map" && selection?.venueId === v.venue_id}
                    onSelect={hasMap ? () => showOnMap(v.venue_id) : undefined}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Modal isOpen={addingClub} onClose={() => setParams({ suggest: null })} title="Add a club" maxWidth="lg">
        {addingClub && <AddClubForm venues={venues} onDone={() => setParams({ suggest: null })} />}
      </Modal>
    </>
  );
}

/** Round search icon that grows into an input; "/" focuses it. */
function SearchPill({
  value,
  onChange,
  disabled,
  open,
  onOpenChange: setOpen,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      e.preventDefault();
      setOpen(true);
      requestAnimationFrame(() => inputRef.current?.focus());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  const update = (v: string) => {
    setDraft(v);
    onChange(v.trim());
  };
  const close = () => {
    update("");
    setOpen(false);
  };

  return (
    <div
      className={`flex h-10 items-center overflow-hidden rounded-full border bg-[#162032] transition-[width,border-color] duration-300 ease-out ${
        open ? "min-w-0 flex-1 border-[#00C8DC]/50 sm:w-72 sm:flex-none" : "w-10 border-[#687FA3]/20 hover:border-[#00C8DC]/40"
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
        aria-label="Search courts"
        aria-expanded={open}
        tabIndex={open ? -1 : 0}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#687FA3] transition-colors hover:text-[#00C8DC] disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
      >
        <Search size={16} className={open ? "text-[#00C8DC]" : undefined} />
      </button>
      <input
        ref={inputRef}
        type="search"
        value={draft}
        onChange={(e) => update(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            close();
          }
        }}
        onBlur={() => {
          if (!draft.trim()) setOpen(false);
        }}
        tabIndex={open ? 0 : -1}
        aria-hidden={!open}
        placeholder="Club, city, region…"
        aria-label="Search courts by club, city or region"
        className="min-w-0 flex-1 bg-transparent pr-1 text-sm text-white placeholder:text-[#687FA3]/70 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {open && (
        <button
          type="button"
          aria-label="Clear and close search"
          onMouseDown={(e) => e.preventDefault()}
          onClick={close}
          className="mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#687FA3] transition-colors hover:bg-[#0E1523] hover:text-white"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

function MapLegend() {
  const dot = "inline-block h-2.5 w-2.5 rounded-full";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#8A9BBA]" aria-label="Legend">
      <span className="inline-flex items-center gap-1.5"><span className={`${dot} bg-[#00C8DC]`} /> Open</span>
      <span className="inline-flex items-center gap-1.5"><span className={`${dot} border-2 border-[#00C8DC]`} /> Unconfirmed or planned</span>
      <span className="inline-flex items-center gap-1.5"><span className={`${dot} bg-[#4A5A78]`} /> Closed</span>
      <span className="text-[#687FA3]">Tap a pin or a club below. Numbers are groups of clubs.</span>
    </div>
  );
}
