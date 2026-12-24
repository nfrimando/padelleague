"use client";

import { supabase } from "@/lib/supabase";
import type { Cover, DatePrecision, SurfaceColor, VenueStatus } from "@/lib/courts/types";

export class AdminApiError extends Error {
  constructor(message: string, readonly errors: Record<string, string> = {}) {
    super(message);
  }
}

/** Authenticated call to /api/admin/courts/*. Throws AdminApiError with field errors. */
export async function courtsAdmin<T = Record<string, unknown>>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE" = "GET",
  body?: unknown,
): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new AdminApiError("You're signed out.");
  const res = await fetch(`/api/admin/courts${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string; errors?: Record<string, string> };
  if (!res.ok) throw new AdminApiError(json.error || `Request failed (${res.status})`, json.errors ?? {});
  return json as T;
}

export type AdminVenue = {
  venue_id: string;
  name: string;
  status: VenueStatus;
  city: string | null;
  province: string | null;
  region: string | null;
  confidence: string | null;
  opened_on: string | null;
  opened_precision: DatePrecision | null;
  closed_on: string | null;
  closed_precision: DatePrecision | null;
  venue_type: string | null;
  access: string | null;
  operator: string | null;
  aliases: string[] | null;
  booking_url: string | null;
  latitude: number | null;
  longitude: number | null;
  google_place_id: string | null;
  last_checked: string | null;
  source_1: string | null;
  source_2: string | null;
  notes: string | null;
  updated_at: string;
  parent_venue_id: string | null;
  site_label: string | null;
  /** Absent until migration 20261227000001 is applied. */
  verified_at?: string | null;
};

/** A live edit (community or admin), newest first. */
export type AdminRevision = {
  id: number;
  venue_id: string;
  user_id: string | null;
  /** The editor's sign-in email. */
  editor: string | null;
  is_admin: boolean;
  kind: "create" | "edit" | "courts";
  before: unknown;
  after: unknown;
  created_at: string;
  reverted_at: string | null;
};

export type AdminCourt = {
  court_id: string;
  venue_id: string;
  court_label: string | null;
  surface_color: SurfaceColor | null;
  color_basis: string | null;
  cover: Cover | null;
  glass: string | null;
  status: VenueStatus;
  added_on: string | null;
  added_precision: DatePrecision | null;
  removed_on: string | null;
  removed_precision: DatePrecision | null;
  notes: string | null;
};

export type AdminHistory = {
  id: number;
  venue_id: string;
  event: string;
  event_date: string | null;
  date_precision: DatePrecision | null;
  detail: string | null;
  source: string | null;
};

export type AdminSubmission = {
  id: number;
  submitted_at: string;
  venue_id: string | null;
  new_venue_name: string | null;
  change_type: string;
  details: string | null;
  source_url: string | null;
  contact_private: string | null;
  review_status: "New" | "Approved" | "Rejected";
  proposed: Record<string, string> | null;
  user_id: string | null;
  reviewed_at: string | null;
};

export type AdminPhoto = {
  id: number;
  venue_id: string;
  storage_path: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  credit_name: string | null;
  status: "pending" | "approved" | "rejected";
  is_cover: boolean;
  created_at: string;
  /** Focal point, object-position %; absent until migration 20261225000004 is applied. */
  focus_x?: number;
  focus_y?: number;
};

export type CourtsAdminData = {
  venues: AdminVenue[];
  courts: AdminCourt[];
  history: AdminHistory[];
  submissions: AdminSubmission[];
  photos: AdminPhoto[];
  revisions: AdminRevision[];
  unlinkedLabels: { label: string; matches: number }[];
};

export const inputCls =
  "block w-full rounded-lg border border-slate-700 bg-slate-950/60 px-2.5 py-1.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-[#00C8DC]/60 focus:outline-none focus:ring-2 focus:ring-[#00C8DC]/30";
export const labelCls = "mb-1 block text-[11px] font-medium uppercase tracking-wide text-slate-400";
export const btnCls =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-[#00C8DC]/50 hover:text-[#00C8DC] disabled:cursor-not-allowed disabled:opacity-50";
export const primaryBtnCls =
  "inline-flex items-center gap-1.5 rounded-lg bg-[#00C8DC] px-3.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50";
export const cardCls = "rounded-xl border border-slate-800 bg-slate-900/60 p-4";
