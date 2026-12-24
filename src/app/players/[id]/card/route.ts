import { getShareCard } from "@/lib/share/playerCardData";
import { parseShareFormat } from "@/lib/share/playerCard";
import { renderShareCard } from "@/lib/share/playerCardImage";

/**
 * GET /players/[id]/card?format=story|post|og — the player's shareable stats
 * card as a PNG. Public data only (nickname, never the real name or photo).
 * `?download=1` asks the browser to save it.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(request.url);
  const format = parseShareFormat(url.searchParams.get("format"));

  let card;
  try {
    card = await getShareCard(id);
  } catch (err) {
    console.error("[share-card]", err);
    return new Response("Could not build the card", { status: 500 });
  }
  if (!card) return new Response("Player not found", { status: 404 });

  const headers: Record<string, string> = {
    "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
  };
  if (url.searchParams.get("download") === "1") {
    const slug = card.nickname.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "player";
    headers["Content-Disposition"] = `attachment; filename="padel-league-${slug}-${format}.png"`;
  }
  return renderShareCard(card, format, { headers });
}
