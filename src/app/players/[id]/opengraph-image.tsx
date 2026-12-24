import { ImageResponse } from "next/og";
import { getShareCard } from "@/lib/share/playerCardData";
import { SHARE_CARD_SIZES } from "@/lib/share/playerCard";
import { renderShareCard } from "@/lib/share/playerCardImage";

export const alt = "Player stats on Padel League PH";
export const size = SHARE_CARD_SIZES.og;
export const contentType = "image/png";
export const revalidate = 3600;

/** Link preview for a player profile: the wide share card (nickname only). */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const card = await getShareCard(id).catch(() => null);
  if (!card) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0E1523", color: "#00C8DC", fontSize: 48, fontWeight: 800 }}>
          PADEL LEAGUE PH
        </div>
      ),
      { ...size },
    );
  }
  return renderShareCard(card, "og");
}
