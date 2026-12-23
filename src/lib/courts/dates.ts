import type { DatePrecision } from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Format a stored partial date without ever showing more precision than we have.
 *   Exact          2023-10-13 -> "13 Oct 2023"
 *   Month          2025-07-01 -> "Jul 2025"
 *   Year           2022-01-01 -> "2022"
 *   No later than  2025-05-14 -> "by 14 May 2025"
 * Returns null when the date is unknown. Parses the string directly (no Date/timezone shifts).
 */
export function formatPartialDate(date: string | null | undefined, precision: DatePrecision | null | undefined): string | null {
  if (!date || !precision) return null;
  const m = date.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const y = m[1];
  const mon = MONTHS[Number(m[2]) - 1];
  const d = String(Number(m[3]));
  if (!mon) return null;
  switch (precision) {
    case "Year":
      return y;
    case "Month":
      return `${mon} ${y}`;
    case "Exact":
      return `${d} ${mon} ${y}`;
    case "No later than":
      return `by ${d} ${mon} ${y}`;
    default:
      return null;
  }
}

/** Exact calendar date for "as of"/"last checked" values (always day precision). */
export function formatExactDate(date: string | null | undefined): string | null {
  return formatPartialDate(date, "Exact");
}
