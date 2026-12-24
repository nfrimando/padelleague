import { ImageResponse } from "next/og";
import { SITE_URL } from "@/lib/siteConfig";
import {
  SHARE_CARD_SIZES,
  sparkPath,
  streakLabel,
  type ShareCard,
  type ShareCardFormat,
} from "./playerCard";

const CYAN = "#00C8DC";
const MUTED = "#8A9BBA";
const DIM = "#687FA3";
const BG = "#0E1523";

const host = SITE_URL.replace(/^https?:\/\/(www\.)?/, "");

function Stat({ value, label, scale }: { value: string; label: string; scale: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ fontSize: 76 * scale, fontWeight: 800, lineHeight: 1, color: "white" }}>{value}</div>
      <div style={{ fontSize: 24 * scale, color: MUTED, marginTop: 10 * scale, letterSpacing: 3 * scale, textTransform: "uppercase" }}>
        {label}
      </div>
    </div>
  );
}

function FormDots({ form, size }: { form: string; size: number }) {
  // Oldest → newest, left to right.
  const dots = form.split("").reverse();
  if (dots.length === 0) return null;
  return (
    <div style={{ display: "flex", gap: size * 0.5 }}>
      {dots.map((r, i) => (
        <div
          key={i}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            background: r === "W" ? CYAN : r === "L" ? "#F87171" : "#334155",
          }}
        />
      ))}
    </div>
  );
}

function Fact({ label, value, scale }: { label: string; value: string; scale: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 22 * scale, color: DIM, letterSpacing: 3 * scale, textTransform: "uppercase" }}>{label}</div>
      <div style={{ fontSize: 40 * scale, color: "white", fontWeight: 700, marginTop: 8 * scale }}>{value}</div>
    </div>
  );
}

function Rating({ card, scale }: { card: ShareCard; scale: number }) {
  const d = card.rating30dDelta;
  const up = d != null && d > 0;
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 24 * scale }}>
      <div style={{ fontSize: 200 * scale, fontWeight: 800, lineHeight: 0.9, color: CYAN }}>
        {card.rating != null ? card.rating.toFixed(2) : "—"}
      </div>
      {d != null && d !== 0 && (
        <div style={{ display: "flex", flexDirection: "column", marginBottom: 14 * scale }}>
          <div style={{ fontSize: 44 * scale, fontWeight: 700, color: up ? "#34D399" : "#F87171" }}>
            {`${up ? "▲" : "▼"} ${Math.abs(d).toFixed(2)}`}
          </div>
          <div style={{ fontSize: 22 * scale, color: DIM }}>last 30 days</div>
        </div>
      )}
    </div>
  );
}

function Spark({ values, width, height }: { values: number[]; width: number; height: number }) {
  const d = sparkPath(values, width, height, 8);
  if (!d) return null;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <path d={d} fill="none" stroke={CYAN} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Story (1080×1920) and post (1080×1350): one tall column. */
function TallCard({ card, format }: { card: ShareCard; format: "story" | "post" }) {
  const story = format === "story";
  const s = story ? 1 : 0.86;
  const { width } = SHARE_CARD_SIZES[format];
  const streak = streakLabel(card.streak);
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: `radial-gradient(circle at 85% 8%, rgba(0,200,220,0.35) 0%, ${BG} 55%)`,
        color: "white",
        padding: `${story ? 120 : 72}px 84px`,
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 28 * s, letterSpacing: 8, color: CYAN, fontWeight: 700 }}>PADEL LEAGUE PH</div>
        <div style={{ fontSize: (card.nickname.length > 12 ? 110 : 150) * s, fontWeight: 800, lineHeight: 1, marginTop: 28 * s }}>
          {card.nickname}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 24, marginTop: 24 * s, fontSize: 30 * s, color: MUTED }}>
          {card.sinceYear ? <div>{`In the league since ${card.sinceYear}`}</div> : null}
          {streak ? <div style={{ color: card.streak > 0 ? CYAN : "#F87171" }}>{`· ${streak}`}</div> : null}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 36 * s }}>
        <div style={{ fontSize: 26 * s, color: DIM, letterSpacing: 4, textTransform: "uppercase" }}>Rating</div>
        <Rating card={card} scale={s} />
        <Spark values={card.spark} width={width - 168} height={story ? 220 : 150} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 48 * s }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <Stat value={String(card.matches)} label="Matches" scale={s} />
          <Stat value={`${card.wins}–${card.losses}`} label="W–L" scale={s} />
          <Stat value={card.winRate != null ? `${card.winRate}%` : "—"} label="Win rate" scale={s} />
        </div>
        {card.form && (
          <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
            <div style={{ fontSize: 24 * s, color: DIM, letterSpacing: 3, textTransform: "uppercase" }}>Last 5</div>
            <FormDots form={card.form} size={34 * s} />
          </div>
        )}
        <div style={{ display: "flex", gap: 40, borderTop: "2px solid rgba(104,127,163,0.25)", paddingTop: 40 * s }}>
          <Fact label="Best duo" value={card.partner ? `${card.partner.nickname} · ${card.partner.matches}` : "—"} scale={s} />
          <Fact label="Home court" value={card.homeCourt?.name ?? "—"} scale={s} />
        </div>
      </div>

      <div style={{ display: "flex", fontSize: 26 * s, color: DIM }}>{`${host}/players/${card.playerId}`}</div>
    </div>
  );
}

/** Link preview (1200×630): two columns. */
function WideCard({ card }: { card: ShareCard }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: `linear-gradient(135deg, #0F4152 0%, ${BG} 60%)`,
        color: "white",
        padding: "56px 64px",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ fontSize: 22, letterSpacing: 6, color: CYAN, fontWeight: 700 }}>PADEL LEAGUE PH · PLAYER</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 92, fontWeight: 800, lineHeight: 1 }}>{card.nickname}</div>
          <div style={{ fontSize: 28, color: MUTED, marginTop: 14 }}>
            {[card.sinceYear ? `Since ${card.sinceYear}` : null, card.homeCourt ? `Home: ${card.homeCourt.name}` : null]
              .filter(Boolean)
              .join(" · ") || "Padel League PH"}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ fontSize: 110, fontWeight: 800, lineHeight: 1, color: CYAN }}>
            {card.rating != null ? card.rating.toFixed(2) : "—"}
          </div>
          <div style={{ fontSize: 22, color: DIM, letterSpacing: 3 }}>RATING</div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 56, alignItems: "flex-end" }}>
        <Stat value={String(card.matches)} label="Matches" scale={0.75} />
        <Stat value={`${card.wins}–${card.losses}`} label="W–L" scale={0.75} />
        <Stat value={card.winRate != null ? `${card.winRate}%` : "—"} label="Win rate" scale={0.75} />
        <div style={{ marginLeft: "auto", fontSize: 22, color: DIM }}>{`${host}/players/${card.playerId}`}</div>
      </div>
    </div>
  );
}

export function renderShareCard(
  card: ShareCard,
  format: ShareCardFormat,
  init?: { headers?: Record<string, string> },
): ImageResponse {
  const size = SHARE_CARD_SIZES[format];
  return new ImageResponse(
    format === "og" ? <WideCard card={card} /> : <TallCard card={card} format={format} />,
    { ...size, headers: init?.headers },
  );
}
