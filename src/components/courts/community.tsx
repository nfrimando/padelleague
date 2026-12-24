"use client";

import { Star } from "lucide-react";
import EmailAuthForm from "@/components/EmailAuthForm";
import { supabase } from "@/lib/supabase";

/** Bearer header for the signed-in user's court-map API calls (empty when signed out). */
export async function courtsAuthHeaders(): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  return session ? { Authorization: `Bearer ${session.access_token}` } : {};
}

/** POST/PATCH/DELETE JSON to a court-map API route as the signed-in user. */
export async function courtsApi<T = Record<string, unknown>>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<{ ok: true; data: T } | { ok: false; error: string; errors: Record<string, string> }> {
  try {
    const res = await fetch(path, {
      method,
      headers: { ...(await courtsAuthHeaders()), ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: string; errors?: Record<string, string> };
    if (!res.ok) return { ok: false, error: json.error ?? "Something went wrong.", errors: json.errors ?? {} };
    return { ok: true, data: json };
  } catch {
    return { ok: false, error: "Couldn't reach the server. Check your connection.", errors: {} };
  }
}

/** Sign-in panel shown in place of a contribution form for signed-out visitors. */
export function CourtsSignIn({ redirectTo, reason }: { redirectTo: string; reason: string }) {
  const google = () =>
    void supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}${redirectTo}`, queryParams: { prompt: "select_account" } },
    });
  return (
    <div className="space-y-4">
      <p className="text-sm text-[#8A9BBA]">{reason} Any account works; you don&apos;t need to be a league member.</p>
      <button type="button" onClick={google}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-[#0E1523] transition-colors hover:bg-white/90">
        Continue with Google
      </button>
      <EmailAuthForm redirectTo={redirectTo} />
    </div>
  );
}

/** Read-only stars, with half-star rounding for averages. */
export function Stars({ value, size = 14, className = "" }: { value: number; size?: number; className?: string }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} aria-label={`${value.toFixed(1)} out of 5 stars`} role="img">
      {[1, 2, 3, 4, 5].map((i) => {
        const fill = rounded >= i ? 1 : rounded >= i - 0.5 ? 0.5 : 0;
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }} aria-hidden="true">
            <Star size={size} className="absolute inset-0 text-[#2A3A57]" fill="currentColor" strokeWidth={0} />
            {fill > 0 && (
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star size={size} className="text-amber-300" fill="currentColor" strokeWidth={0} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
