"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, Check, ChevronLeft, Plus, RefreshCw, Search } from "lucide-react";
import { courtsAdmin, inputCls, type CourtsAdminData } from "./api";
import VenueEditor from "./VenueEditor";
import CourtsQueue from "./CourtsQueue";
import MatchVenuesPanel from "./MatchVenuesPanel";
import RecentEdits from "./RecentEdits";
import { venueTodos, type VenueStepKey } from "./venueChecklist";

type Section = "venues" | "edits" | "queue" | "matches";
type Needs = "all" | VenueStepKey;

/** Within the last 24 hours (outside the component so the purity lint knows it isn't render). */
const isLastDay = (iso: string) => Date.parse(iso) > Date.now() - 24 * 3600 * 1000;

const NEEDS: { value: Needs; label: string }[] = [
  { value: "all", label: "All" },
  { value: "photos", label: "Needs photo" },
  { value: "location", label: "Needs location" },
  { value: "courts", label: "Needs courts" },
  { value: "basics", label: "Needs basics" },
];

/**
 * Admin › Courts: edit venues and courts (with Google Maps links for coordinates),
 * review community suggestions and photos, and link match labels to venues.
 */
export function CourtsTab({ enabled }: { enabled: boolean }) {
  const searchParams = useSearchParams();
  const [data, setData] = useState<CourtsAdminData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [section, setSection] = useState<Section>("venues");
  const [selected, setSelected] = useState<string | null>(() => searchParams.get("venue"));
  const [query, setQuery] = useState("");
  const [needs, setNeeds] = useState<Needs>("all");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await courtsAdmin<CourtsAdminData>(""));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load on first show; reloads are explicit (after saves or via the refresh button).
    if (enabled && !data) void reload();
  }, [enabled, data, reload]);

  const venues = useMemo(() => data?.venues ?? [], [data]);
  const todos = useMemo(
    () => new Map(data ? data.venues.map((v) => [v.venue_id, venueTodos(v, data)]) : []),
    [data],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return venues.filter(
      (v) =>
        (needs === "all" || todos.get(v.venue_id)?.includes(needs)) &&
        (!q || [v.name, v.venue_id, v.city, v.province, ...(v.aliases ?? [])].filter(Boolean).join(" ").toLowerCase().includes(q)),
    );
  }, [venues, query, needs, todos]);
  const missingLocation = venues.filter((v) => v.latitude == null).length;
  const complete = venues.filter((v) => (todos.get(v.venue_id) ?? []).length === 0).length;
  const verifiedCount = venues.filter((v) => v.verified_at).length;
  // Community edits from the last 24 hours that are still live.
  const recentCommunity = (data?.revisions ?? []).filter(
    (r) => !r.is_admin && !r.reverted_at && isLastDay(r.created_at),
  ).length;
  const queueCount =
    (data?.submissions.filter((s) => s.review_status === "New").length ?? 0) +
    (data?.photos.filter((p) => p.status === "pending").length ?? 0);

  if (!enabled) return null;
  if (!data) {
    return (
      <div className="text-sm text-slate-400">
        {error ? (
          <span className="text-rose-400">
            {error}{" "}
            <button type="button" onClick={() => void reload()} className="underline">Retry</button>
          </span>
        ) : (
          "Loading courts…"
        )}
      </div>
    );
  }

  const tabs: { key: Section; label: string; badge?: number }[] = [
    { key: "venues", label: "Venues" },
    { key: "edits", label: "Recent edits", badge: recentCommunity },
    { key: "queue", label: "Review queue", badge: queueCount },
    { key: "matches", label: "Match venues", badge: data.unlinkedLabels.length },
  ];

  return (
    <div className="space-y-4 text-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Courts &amp; clubs</h2>
          <p className="text-xs text-slate-400">
            {venues.length} venues · {verifiedCount} verified · {complete} complete · {missingLocation} without a location · changes show on{" "}
            <a href="/courts" target="_blank" className="text-[#00C8DC] hover:underline">/courts</a> at once
          </p>
        </div>
        <button type="button" onClick={() => void reload()} disabled={loading}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="flex gap-1 border-b border-slate-800">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setSection(t.key)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm transition-colors ${
              section === t.key ? "border-[#00C8DC] text-white" : "border-transparent text-slate-400 hover:text-white"
            }`}>
            {t.label}
            {!!t.badge && (
              <span className="rounded-full bg-[#00C8DC] px-1.5 text-[10px] font-black text-slate-950">{t.badge}</span>
            )}
          </button>
        ))}
      </div>

      {section === "venues" && (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
          {/* On phones the list and the editor take turns. */}
          <aside className={`space-y-2 lg:sticky lg:top-4 ${selected ? "hidden lg:block" : ""}`}>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a venue…"
                  className={`${inputCls} pl-8`} />
              </div>
              <button type="button" onClick={() => setSelected("new")} title="New venue"
                className="rounded-lg border border-slate-700 px-2.5 text-slate-300 hover:border-[#00C8DC]/50 hover:text-[#00C8DC]">
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <div role="radiogroup" aria-label="Show venues" className="flex flex-wrap gap-1">
              {NEEDS.map((n) => {
                const count = n.value === "all" ? venues.length : venues.filter((v) => todos.get(v.venue_id)?.includes(n.value as VenueStepKey)).length;
                if (n.value !== "all" && count === 0) return null;
                const on = needs === n.value;
                return (
                  <button key={n.value} type="button" role="radio" aria-checked={on} onClick={() => setNeeds(n.value)}
                    className={`rounded-full border px-2 py-0.5 text-[11px] transition-colors ${
                      on ? "border-[#00C8DC]/60 bg-[#00C8DC]/15 text-[#00C8DC]" : "border-slate-700 text-slate-400 hover:text-white"
                    }`}>
                    {n.label} <span className="text-slate-500">{count}</span>
                  </button>
                );
              })}
            </div>
            <ul className="max-h-[70vh] overflow-y-auto rounded-xl border border-slate-800">
              {shown.map((v) => {
                const missing = todos.get(v.venue_id) ?? [];
                return (
                  <li key={v.venue_id}>
                    <button type="button" onClick={() => setSelected(v.venue_id)}
                      className={`flex w-full items-center justify-between gap-2 border-b border-slate-800/70 px-3 py-2 text-left text-sm last:border-b-0 hover:bg-slate-800/50 ${
                        selected === v.venue_id ? "bg-[#00C8DC]/10 text-white" : "text-slate-300"
                      }`}>
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{v.name}</span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {v.parent_venue_id
                            ? `Site of ${data.venues.find((p) => p.venue_id === v.parent_venue_id)?.name ?? v.parent_venue_id}`
                            : `${v.city ?? "—"} · ${v.status}`}
                        </span>
                      </span>
                      {v.verified_at && (
                        <BadgeCheck className="ml-auto h-3.5 w-3.5 shrink-0 text-[#7FE7F2]" aria-label="Verified" />
                      )}
                      {missing.length === 0 ? (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-400/90" title="Complete">
                          <Check className="h-3 w-3 text-slate-950" strokeWidth={3} />
                        </span>
                      ) : (
                        <span className="shrink-0 text-[10px] text-amber-300/90" title={`Missing: ${missing.join(", ")}`}>
                          {missing.length} to fill
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
              {shown.length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-500">No venues match.</li>}
            </ul>
          </aside>

          <section className="min-w-0">
            {selected && (
              <button type="button" onClick={() => setSelected(null)}
                className="mb-3 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white lg:hidden">
                <ChevronLeft className="h-3.5 w-3.5" /> All venues
              </button>
            )}
            {selected ? (
              <VenueEditor
                key={selected}
                venueId={selected === "new" ? null : selected}
                data={data}
                onSaved={async (id) => {
                  await reload();
                  if (id) setSelected(id);
                }}
                onDeleted={async () => {
                  setSelected(null);
                  await reload();
                }}
              />
            ) : (
              <p className="hidden rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400 lg:block">
                Pick a venue to fill in, or <button type="button" onClick={() => setSelected("new")} className="text-[#00C8DC] hover:underline">add a new one</button>.
                <span className="mt-2 block text-xs text-slate-500">
                  {complete} of {venues.length} venues are complete. Use the filters to find what&apos;s missing a photo, a location or courts.
                </span>
              </p>
            )}
          </section>
        </div>
      )}

      {section === "edits" && <RecentEdits data={data} onChanged={reload} />}
      {section === "queue" && <CourtsQueue data={data} onChanged={reload} />}
      {section === "matches" && <MatchVenuesPanel data={data} onChanged={reload} />}
    </div>
  );
}
