import type { MatchWithTeams } from "@/lib/types";

export function formatMatchDate(date: string | null, time?: string | null): string {
  if (!date) return "No date";
  const d = new Date(`${date}T00:00:00`);
  const day = d.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" });
  if (!time) return day;
  const [h, m] = time.split(":").map(Number);
  const t = new Date(2000, 0, 1, h, m).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
  return `${day} · ${t}`;
}

/** Whole days from `date` to `today` (both YYYY-MM-DD); positive = in the past. */
export function daysAgo(date: string, today: string): number {
  return Math.round(
    (new Date(`${today}T00:00:00Z`).getTime() - new Date(`${date}T00:00:00Z`).getTime()) / 86_400_000,
  );
}

export function statusTone(match: Pick<MatchWithTeams, "status">): "cyan" | "sky" | "amber" | "slate" | "rose" {
  switch (match.status) {
    case "completed":
      return "cyan";
    case "scheduled":
      return "sky";
    case "forfeit":
      return "amber";
    case "cancelled":
      return "rose";
    default:
      return "slate";
  }
}
