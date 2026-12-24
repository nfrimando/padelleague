"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ExternalLink, MapPin, Plus, RefreshCw, Search } from "lucide-react";
import { courtsAdmin, inputCls, type CourtsAdminData } from "./api";
import VenueEditor from "./VenueEditor";
import CourtsQueue from "./CourtsQueue";
import MatchVenuesPanel from "./MatchVenuesPanel";

type Section = "venues" | "queue" | "matches";

/**
 * Admin › Courts: edit venues and courts (with Google Maps links for coordinates),
 * review community suggestions, photos and reviews, and link match labels to venues.
 */
export function CourtsTab({ enabled }: { enabled: boolean }) {
  const searchParams = useSearchParams();
  const [data, setData] = useState<CourtsAdminData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [section, setSection] = useState<Section>("venues");
  const [selected, setSelected] = useState<string | null>(() => searchParams.get("venue"));
  const [query, setQuery] = useState("");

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
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return venues;
    return venues.filter((v) =>
      [v.name, v.venue_id, v.city, v.province, ...(v.aliases ?? [])].filter(Boolean).join(" ").toLowerCase().includes(q),
    );
  }, [venues, query]);
  const missingLocation = venues.filter((v) => v.latitude == null).length;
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
    { key: "queue", label: "Review queue", badge: queueCount },
    { key: "matches", label: "Match venues", badge: data.unlinkedLabels.length },
  ];

  return (
    <div className="space-y-4 text-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Courts &amp; clubs</h2>
          <p className="text-xs text-slate-400">
            {venues.length} venues · {missingLocation} without a location · changes show on{" "}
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
          <aside className="space-y-2 lg:sticky lg:top-4">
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
            <ul className="max-h-[70vh] overflow-y-auto rounded-xl border border-slate-800">
              {shown.map((v) => (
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
                    {v.latitude == null && <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-400/80" aria-label="No location" />}
                  </button>
                </li>
              ))}
            </ul>
          </aside>

          <section className="min-w-0">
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
              <p className="rounded-xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
                Pick a venue to edit, or <button type="button" onClick={() => setSelected("new")} className="text-[#00C8DC] hover:underline">add a new one</button>.
                {missingLocation > 0 && (
                  <span className="mt-2 block text-xs text-slate-500">
                    Venues with an amber pin have no location yet. Paste their Google Maps link to put them on the map.
                  </span>
                )}
              </p>
            )}
            {selected && selected !== "new" && (
              <a href={`/courts/${selected}`} target="_blank"
                className="mt-3 inline-flex items-center gap-1 text-xs text-slate-400 hover:text-[#00C8DC]">
                View public page <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </section>
        </div>
      )}

      {section === "queue" && <CourtsQueue data={data} onChanged={reload} />}
      {section === "matches" && <MatchVenuesPanel data={data} onChanged={reload} />}
    </div>
  );
}
