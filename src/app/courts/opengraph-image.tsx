import { ImageResponse } from "next/og";
import { getCourtsData } from "@/lib/courts/data";
import { MAIN_FRAME, REGION_PATHS } from "@/components/courts/phMapData";

export const alt = "Map of padel courts in the Philippines";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Image() {
  const { totals } = await getCourtsData();
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAIN_FRAME.width} ${MAIN_FRAME.height}">` +
    REGION_PATHS.map((r) => `<path d="${r.d}" fill="#18243A" stroke="#2B3E63" stroke-width="0.8"/>`).join("") +
    `</svg>`;
  const mapSrc = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  const mapH = 600;
  const mapW = Math.round((MAIN_FRAME.width / MAIN_FRAME.height) * mapH);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#0E1523", color: "white", padding: "56px 64px", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 22, letterSpacing: 6, color: "#00C8DC", fontWeight: 700 }}>PADEL LEAGUE PH</div>
            <div style={{ fontSize: 68, fontWeight: 900, lineHeight: 1.05, marginTop: 18 }}>Padel courts in the Philippines</div>
          </div>
          <div style={{ display: "flex", gap: 48 }}>
            {[
              [totals.venuesByStatus.Open, "open venues"],
              [totals.courtsOpen, "open courts"],
              [totals.regions, "regions"],
            ].map(([n, l]) => (
              <div key={String(l)} style={{ display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: 64, fontWeight: 900 }}>{String(n)}</div>
                <div style={{ fontSize: 22, color: "#8A9BBA" }}>{String(l)}</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 22, color: "#687FA3" }}>padelph.org/courts</div>
        </div>
        <img src={mapSrc} width={mapW} height={mapH} alt="" style={{ marginTop: -40 }} />
      </div>
    ),
    { ...size },
  );
}
