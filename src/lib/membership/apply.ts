/**
 * Pure rules for a membership application (/join), shared by the form and
 * `POST /api/membership/apply`.
 */

/** Members an applicant must name; they're invited to rate the applicant's level. */
export const MIN_REFERRERS = 2;

/** Members the form asks for: more than the minimum, so a slow rater doesn't hold up approval. */
export const ASKED_REFERRERS = 3;

/** Minimum characters before the member search runs (matches `search_league_players`). */
export const MIN_SEARCH_CHARS = 3;

export const DEFAULT_COUNTRY_CODE = "+63";

/**
 * Normalize a phone number to "+<code> <digits>" (the stored format, e.g. "+63 9171234567").
 *
 * - "+…" input keeps its own country code: "+65 8123 4567" → "+65 81234567".
 * - Otherwise the given country code applies, and a PH trunk zero is dropped:
 *   "0917 123 4567" → "+63 9171234567", "917-123-4567" → "+63 9171234567".
 *
 * Returns null if it isn't a plausible number.
 */
export function normalizePhone(raw: string, countryCode: string = DEFAULT_COUNTRY_CODE): string | null {
  const input = raw.trim();
  if (!input) return null;

  if (input.startsWith("+")) {
    const digits = input.slice(1).replace(/\D/g, "");
    // A PH number written in full is common; split its code off for readability.
    if (digits.startsWith("63") && digits.length === 12) return `+63 ${digits.slice(2)}`;
    if (digits.length < 8 || digits.length > 15) return null;
    // Unknown split between code and number: keep it as one run of digits.
    return `+${digits}`;
  }

  const code = countryCode.trim();
  if (!/^\+\d{1,4}$/.test(code)) return null;
  let digits = input.replace(/\D/g, "");
  if (code === "+63") {
    if (digits.startsWith("63") && digits.length === 12) digits = digits.slice(2);
    if (digits.startsWith("0")) digits = digits.slice(1);
    // PH mobiles are 10 digits starting with 9; landlines are 9–10 digits.
    if (digits.length < 9 || digits.length > 10) return null;
  } else if (digits.length < 6 || digits.length > 14) {
    return null;
  }
  return `${code} ${digits}`;
}

/** "Lance Agril Gulfo" → "Lance G."; one word stays as is. */
export function shortName(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/** First word of a full name, as a default nickname. */
export function firstName(name: string | null | undefined): string {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ApplicationInput = {
  name: string;
  nickname: string;
  phone: string;
  countryCode?: string;
  referrerIds: number[];
  email?: string | null;
  forSomeoneElse?: boolean;
  /** Required when applying for someone else without being signed in as a member. */
  submittedByName?: string | null;
  submitterIsMember?: boolean;
};

export type ValidApplication = {
  name: string;
  nickname: string;
  contact: string;
  referrerIds: number[];
  email: string | null;
  forSomeoneElse: boolean;
  submittedByName: string | null;
};

/** What's still missing, in plain words, for the form's submit bar. Empty when it's ready. */
export function missingForApplication(input: ApplicationInput): string[] {
  const missing: string[] = [];
  const them = input.forSomeoneElse;
  if (!input.name.trim()) missing.push(them ? "their name" : "your name");
  if (!input.nickname.trim()) missing.push("a nickname");
  if (!input.phone.trim()) missing.push(them ? "their phone" : "your phone");
  else if (!normalizePhone(input.phone, input.countryCode)) missing.push("a valid phone number");
  const email = input.email?.trim();
  if (email && !EMAIL_RE.test(email)) missing.push("a valid email");
  if (them && !input.submitterIsMember && !input.submittedByName?.trim()) missing.push("your own name");
  const picked = new Set(input.referrerIds).size;
  if (picked < MIN_REFERRERS) {
    const left = MIN_REFERRERS - picked;
    missing.push(`${left} more member${left === 1 ? "" : "s"}`);
  }
  return missing;
}

/** Validate and normalize an application. */
export function validateApplication(
  input: ApplicationInput,
): { ok: true; value: ValidApplication } | { ok: false; error: string } {
  const missing = missingForApplication(input);
  if (missing.length > 0) return { ok: false, error: `Still needed: ${missing.join(", ")}.` };
  return {
    ok: true,
    value: {
      name: input.name.trim().replace(/\s+/g, " "),
      nickname: input.nickname.trim(),
      contact: normalizePhone(input.phone, input.countryCode)!,
      referrerIds: [...new Set(input.referrerIds)],
      email: input.email?.trim().toLowerCase() || null,
      forSomeoneElse: Boolean(input.forSomeoneElse),
      submittedByName: input.submittedByName?.trim() || null,
    },
  };
}

/**
 * Split a phone into the `players` columns: "+63 9171234567" → { code: "+63", number: "9171234567" }.
 * Accepts anything `normalizePhone` does (an application's `applicant_contact`, an admin's typed
 * number, "+63 +639171234567"). Returns null when it isn't a plausible number or the country
 * code can't be told apart from the number (e.g. "+6591234567" with no space).
 */
export function splitPhone(raw: string | null | undefined): { code: string; number: string } | null {
  const input = raw?.trim();
  if (!input) return null;
  // "+63 917…" / "+63 +63917…": read the number after the code with that code as its default.
  const parts = input.match(/^(\+\d{1,4})\s+(.+)$/);
  const normalized = parts ? normalizePhone(parts[2], parts[1]) : normalizePhone(input);
  const split = normalized?.match(/^(\+\d{1,4}) (\d{6,15})$/);
  return split ? { code: split[1], number: split[2] } : null;
}
