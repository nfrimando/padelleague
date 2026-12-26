"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap, MapLayerMouseEvent, Popup } from "maplibre-gl";
import { venuePins } from "@/lib/courts/assemble";
import type { Venue } from "@/lib/courts/types";
import ClubMapCard from "./ClubMapCard";

// Free dark basemap from OpenStreetMap data (OpenFreeMap: no key, no usage limit).
const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";
const PH_BOUNDS: [[number, number], [number, number]] = [[116.9, 4.6], [126.6, 21.1]];
// The map never leaves the Philippines: a little sea around PH_BOUNDS so its padded fit still fits.
const MAX_BOUNDS: [[number, number], [number, number]] = [[112.5, 2.5], [131.0, 23.0]];
const FOCUS_ZOOM = 15;
const CYAN = "#00C8DC";
const NAVY = "#0E1523";

export type MapSelection = { venueId: string; siteId: string } | null;

type PinProps = { venueId: string; siteId: string; name: string; status: string; courts: number };
type Pin = { lng: number; lat: number; props: PinProps };

function toCollection(pins: Pin[]): GeoJSON.FeatureCollection<GeoJSON.Point, PinProps> {
  return {
    type: "FeatureCollection",
    features: pins.map((p) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: p.props,
    })),
  };
}

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Street map of the clubs. One colour for every club; a pin per location (a club with sites
 * gets one per site). Clicking a pin flies to it and opens the club card, whose main action
 * is the club page. Nearby pins cluster when zoomed out.
 */
export default function CourtsMap({
  venues,
  selection,
  onSelect,
}: {
  venues: Venue[];
  selection: MapSelection;
  onSelect: (s: MapSelection) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  const pins = useMemo<Pin[]>(
    () =>
      venues.flatMap((v) =>
        venuePins(v).map((p) => {
          // A site's pin uses the site's own name ("Play Padel Pavilion"), its status and courts.
          const site = v.sites.find((s) => s.venue_id === p.siteId);
          return {
            lng: p.longitude,
            lat: p.latitude,
            props: {
              venueId: v.venue_id,
              siteId: p.siteId,
              name: site?.name ?? v.name,
              status: site?.status ?? v.status,
              courts: site?.courtsRecorded ?? v.courtsRecorded,
            },
          };
        }),
      ),
    [venues],
  );
  const pinsKey = useMemo(() => pins.map((p) => p.props.siteId).join(","), [pins]);

  // ── Create the map once ──────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;
    (async () => {
      const maplibre = (await import("maplibre-gl")).default;
      if (cancelled || !containerRef.current) return;
      map = new maplibre.Map({
        container: containerRef.current,
        style: STYLE_URL,
        bounds: PH_BOUNDS,
        maxBounds: MAX_BOUNDS,
        renderWorldCopies: false,
        fitBoundsOptions: { padding: 24 },
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        // One finger moves the map, as people expect; the page scrolls from around it.
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      popupRef.current = new maplibre.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 12,
        className: "courts-map-popup",
      });
      map.on("error", (e) => {
        // Tile hiccups are retried by the map; only a style failure leaves it blank.
        if (!map?.isStyleLoaded() && String(e.error?.message ?? "").toLowerCase().includes("style")) setFailed(true);
      });
      map.on("load", () => {
        if (!map) return;
        map.addSource("clubs", {
          type: "geojson",
          data: toCollection([]),
          cluster: true,
          clusterMaxZoom: 11,
          clusterRadius: 44,
        });
        map.addSource("selected", { type: "geojson", data: toCollection([]) });

        map.addLayer({
          id: "clusters",
          type: "circle",
          source: "clubs",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": CYAN,
            "circle-opacity": 0.22,
            "circle-stroke-color": CYAN,
            "circle-stroke-width": 1.5,
            "circle-radius": ["step", ["get", "point_count"], 15, 4, 19, 10, 24],
          },
        });
        map.addLayer({
          id: "cluster-count",
          type: "symbol",
          source: "clubs",
          filter: ["has", "point_count"],
          layout: {
            "text-field": ["get", "point_count_abbreviated"],
            "text-font": ["Noto Sans Regular"],
            "text-size": 12,
            "text-allow-overlap": true,
          },
          paint: { "text-color": "#FFFFFF" },
        });
        map.addLayer({
          id: "pins",
          type: "circle",
          source: "clubs",
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-radius": [
              "interpolate", ["linear"], ["zoom"],
              5, ["+", 4, ["*", 0.3, ["min", ["get", "courts"], 10]]],
              14, ["+", 7, ["*", 0.5, ["min", ["get", "courts"], 10]]],
            ],
            "circle-color": ["match", ["get", "status"], "Closed", "#4A5A78", ["Unconfirmed", "Planned"], NAVY, CYAN],
            "circle-stroke-color": ["match", ["get", "status"], ["Unconfirmed", "Planned"], CYAN, NAVY],
            "circle-stroke-width": 2,
            "circle-opacity": ["match", ["get", "status"], ["Closed", "Temporarily closed"], 0.6, 1],
          },
        });
        map.addLayer({
          id: "pin-labels",
          type: "symbol",
          source: "clubs",
          filter: ["!", ["has", "point_count"]],
          minzoom: 11.5,
          layout: {
            "text-field": ["get", "name"],
            "text-font": ["Noto Sans Regular"],
            "text-size": 12,
            "text-offset": [0, 1.3],
            "text-anchor": "top",
            "text-max-width": 10,
          },
          paint: { "text-color": "#C8D3E6", "text-halo-color": NAVY, "text-halo-width": 1.5 },
        });
        // The selected club: a halo on each of its locations, drawn above clusters so it
        // stays visible while zoomed out.
        map.addLayer({
          id: "selected-halo",
          type: "circle",
          source: "selected",
          paint: { "circle-radius": 20, "circle-color": CYAN, "circle-opacity": 0.18 },
        });
        map.addLayer({
          id: "selected-pin",
          type: "circle",
          source: "selected",
          paint: {
            "circle-radius": 9,
            "circle-color": CYAN,
            "circle-stroke-color": "#FFFFFF",
            "circle-stroke-width": 2.5,
          },
        });

        const pick = (e: MapLayerMouseEvent) => {
          const p = e.features?.[0]?.properties as PinProps | undefined;
          if (p) onSelectRef.current({ venueId: p.venueId, siteId: p.siteId });
        };
        map.on("click", "pins", pick);
        map.on("click", "selected-pin", pick);
        map.on("click", "clusters", async (e) => {
          const f = e.features?.[0];
          if (!f || !map) return;
          const source = map.getSource("clubs") as GeoJSONSource;
          const zoom = await source.getClusterExpansionZoom(f.properties?.cluster_id);
          map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: zoom + 0.5 });
        });
        map.on("click", (e) => {
          if (!map) return;
          const hit = map.queryRenderedFeatures(e.point, { layers: ["pins", "clusters", "selected-pin"] });
          if (hit.length === 0) onSelectRef.current(null);
        });

        // Hover: pointer cursor and the club name (desktop).
        for (const layer of ["pins", "clusters", "selected-pin"]) {
          map.on("mouseenter", layer, () => map && (map.getCanvas().style.cursor = "pointer"));
          map.on("mouseleave", layer, () => {
            if (!map) return;
            map.getCanvas().style.cursor = "";
            popupRef.current?.remove();
          });
        }
        map.on("mousemove", "pins", (e) => {
          const f = e.features?.[0];
          if (!f || !map || !popupRef.current) return;
          const name = (f.properties as PinProps).name;
          popupRef.current
            .setLngLat((f.geometry as GeoJSON.Point).coordinates as [number, number])
            .setText(name)
            .addTo(map);
        });

        mapRef.current = map;
        setReady(true);
      });
    })().catch((err) => {
      console.error("[courts] map failed to start:", err);
      setFailed(true);
    });
    return () => {
      cancelled = true;
      popupRef.current?.remove();
      map?.remove();
      mapRef.current = null;
    };
  }, []);

  // ── Data: the filtered clubs, then fit them in view ─────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    (map.getSource("clubs") as GeoJSONSource).setData(toCollection(pins));
    if (selection) return;
    if (pins.length === 0) {
      map.fitBounds(PH_BOUNDS, { padding: 24, duration: reducedMotion() ? 0 : 600 });
      return;
    }
    let [w, s, e, n] = [180, 90, -180, -90];
    for (const p of pins) {
      w = Math.min(w, p.lng); e = Math.max(e, p.lng);
      s = Math.min(s, p.lat); n = Math.max(n, p.lat);
    }
    map.fitBounds([[w, s], [e, n]], { padding: 56, maxZoom: 13, duration: reducedMotion() ? 0 : 600 });
    // Fit only when the set of pins changes, not on every selection change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pinsKey]);

  // ── Selection: highlight the club's locations and fly to the chosen one ─────
  const selectedVenue = selection ? venues.find((v) => v.venue_id === selection.venueId) ?? null : null;
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const mine = selection ? pins.filter((p) => p.props.venueId === selection.venueId) : [];
    (map.getSource("selected") as GeoJSONSource).setData(toCollection(mine));
    const target = mine.find((p) => p.props.siteId === selection?.siteId) ?? mine[0];
    if (!target) return;
    const el = map.getContainer();
    // Same breakpoint as the card's layout (Tailwind sm: is the viewport, not the map).
    const wide = window.matchMedia("(min-width: 640px)").matches;
    map.flyTo({
      center: [target.lng, target.lat],
      zoom: Math.max(map.getZoom(), FOCUS_ZOOM),
      // Keep the pin clear of the card: card on the left (w-80) on wide screens, a bottom
      // sheet (~300px) on phones. offset moves the target off the map's centre.
      offset: wide ? [170, 0] : [0, -Math.min(150, el.clientHeight / 4)],
      duration: reducedMotion() ? 0 : 1100,
      essential: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selection?.venueId, selection?.siteId]);

  // Escape closes the card.
  useEffect(() => {
    if (!selection) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onSelectRef.current(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection]);

  return (
    <div className="relative h-[55vh] min-h-[380px] overflow-hidden rounded-2xl border border-[#687FA3]/15 bg-[#0E1523] lg:h-[calc(100vh-9rem)]">
      <div
        ref={containerRef}
        // MapLibre makes its container position:relative, so size it with h-full rather than inset-0.
        className="courts-map h-full w-full"
        role="region"
        aria-label={`Map of ${pins.length} padel club locations. The list has every club.`}
      />
      {!ready && !failed && (
        <div className="pointer-events-none absolute inset-0 animate-pulse bg-[#121b2c]" aria-hidden="true" />
      )}
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-[#8A9BBA]">
          The map couldn&apos;t load. Every club is in the list.
        </div>
      )}
      {selectedVenue && selection && (
        <ClubMapCard venue={selectedVenue} siteId={selection.siteId} onClose={() => onSelect(null)} />
      )}
    </div>
  );
}
