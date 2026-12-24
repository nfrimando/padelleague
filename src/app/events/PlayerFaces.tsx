"use client";

/** Enough of a player to draw an avatar and a label. */
type Face = { name?: string | null; nickname?: string | null; image_link?: string | null };

/**
 * Small avatar for event pages. Players come from `usePlayers`, which already
 * applies the privacy rule (no photo and nickname only for non-members).
 */
export function PlayerAvatar({
  player,
  size = "h-8 w-8",
  className = "",
}: {
  player: Face | undefined;
  size?: string;
  className?: string;
}) {
  const label = player?.nickname || player?.name || "?";
  const photo = player?.image_link && player.image_link !== "null" ? player.image_link : null;
  const base = `${size} ${className} shrink-0 rounded-full ring-2 ring-[#0E1523] overflow-hidden bg-[#22304a]`;
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt={label} className={`${base} object-cover`} />;
  }
  const initials = label
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span
      title={label}
      className={`${base} flex items-center justify-center text-[10px] font-black text-[#9fb0cc]`}
    >
      {initials}
    </span>
  );
}

export function playerLabel(player: Face | undefined): string {
  return player?.name || player?.nickname || "Player";
}
