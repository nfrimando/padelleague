import { ImageResponse } from "next/og";
import { getVenue } from "@/lib/courts/data";
import { SURFACE_HEX } from "@/lib/courts/colors";

export const alt = "Padel club on the Padel League PH court map";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ venue_id: string }> }) {
  const { venue_id } = await params;
  const v = await getVenue(venue_id);
  const name = v?.name ?? "Padel club";
  const where = v ? [v.city, v.province].filter(Boolean).join(", ") : "";
  const swatches = (v?.colors ?? []).flatMap((c) => (c.color ? [SURFACE_HEX[c.color]] : []));
  const accent = swatches[0] ?? "#00C8DC";
  const stats: Array<[string, string]> = [];
  if (v?.courtsRecorded) stats.push([String(v.courtsRecorded), v.courtsRecorded === 1 ? "court" : "courts"]);
  if (v?.league?.matches) {
    stats.push([String(v.league.matches), "league matches"]);
    stats.push([String(v.league.players), "players"]);
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: `linear-gradient(135deg, ${accent}55 0%, #0E1523 60%)`,
          color: "white",
          padding: "56px 64px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 22, letterSpacing: 6, color: "#00C8DC", fontWeight: 700 }}>PADEL LEAGUE PH · COURTS</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 84, fontWeight: 900, lineHeight: 1.02 }}>{name}</div>
          {where && <div style={{ fontSize: 32, color: "#C8D3E6", marginTop: 12 }}>{where}</div>}
          {swatches.length > 0 && (
            <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
              {swatches.map((hex, i) => (
                <div key={i} style={{ width: 28, height: 28, borderRadius: 14, background: hex, border: "2px solid rgba(255,255,255,0.3)" }} />
              ))}
            </div>
          )}
        </div>
        <div style={{ display: "flex", gap: 56, alignItems: "flex-end" }}>
          {stats.map(([n, l]) => (
            <div key={l} style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ fontSize: 60, fontWeight: 900 }}>{n}</div>
              <div style={{ fontSize: 22, color: "#8A9BBA" }}>{l}</div>
            </div>
          ))}
          <div style={{ marginLeft: "auto", fontSize: 22, color: "#687FA3" }}>{`padelph.org/courts/${venue_id}`}</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
