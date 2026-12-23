import { CHANGE_TYPES, type ChangeType } from "./types";

export const SUBMISSION_LIMITS = {
  details: { min: 10, max: 4000 },
  newVenueName: 200,
  sourceUrl: 1000,
  contact: 300,
  /** Seconds a human needs at least to fill the form. Faster = likely a bot. */
  minFillSeconds: 3,
  perIpPerHour: 5,
  globalPerHour: 60,
};

export type SubmissionInput = {
  venue_id: string | null;
  new_venue_name: string | null;
  change_type: ChangeType;
  details: string;
  source_url: string | null;
  contact_private: string | null;
};

export type ValidationResult =
  | { ok: true; value: SubmissionInput }
  | { ok: false; errors: Record<string, string> };

function str(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t : null;
}

/** Shared by the form (instant feedback) and the API route (authoritative). */
export function validateSubmission(body: Record<string, unknown>): ValidationResult {
  const errors: Record<string, string> = {};
  const venue_id = str(body.venue_id);
  const new_venue_name = str(body.new_venue_name);
  const change_type = str(body.change_type) as ChangeType | null;
  const details = str(body.details);
  const source_url = str(body.source_url);
  const contact_private = str(body.contact_private);

  if (!change_type || !CHANGE_TYPES.includes(change_type)) errors.change_type = "Choose what kind of change this is.";
  if (change_type === "New venue") {
    if (!new_venue_name) errors.new_venue_name = "Enter the club's name.";
  } else if (!venue_id) {
    errors.venue_id = "Missing venue.";
  }
  if (venue_id && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(venue_id)) errors.venue_id = "Unknown venue.";
  if (new_venue_name && new_venue_name.length > SUBMISSION_LIMITS.newVenueName) errors.new_venue_name = "That name is too long.";

  if (!details || details.length < SUBMISSION_LIMITS.details.min) errors.details = `Tell us a bit more (at least ${SUBMISSION_LIMITS.details.min} characters).`;
  else if (details.length > SUBMISSION_LIMITS.details.max) errors.details = `Please keep it under ${SUBMISSION_LIMITS.details.max} characters.`;

  if (source_url) {
    let ok = false;
    try {
      const u = new URL(source_url);
      ok = (u.protocol === "http:" || u.protocol === "https:") && source_url.length <= SUBMISSION_LIMITS.sourceUrl;
    } catch {
      ok = false;
    }
    if (!ok) errors.source_url = "Enter a full link starting with https://";
  }
  if (contact_private && contact_private.length > SUBMISSION_LIMITS.contact) errors.contact_private = "That's too long.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      venue_id: change_type === "New venue" ? null : venue_id,
      new_venue_name: change_type === "New venue" ? new_venue_name : null,
      change_type: change_type!,
      details: details!,
      source_url,
      contact_private,
    },
  };
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
