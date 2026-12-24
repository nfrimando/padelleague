"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Loader2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

// Shared building blocks for the admin panel. Dark only, cyan accent (#00C8DC).

export const inputCls =
  "w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#00C8DC]/60 focus:outline-none focus:ring-2 focus:ring-[#00C8DC]/20 disabled:cursor-not-allowed disabled:opacity-60";

export class AdminRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details: string[] = [],
  ) {
    super(message);
  }
}

/** Authenticated JSON call to an admin API route. Throws AdminRequestError on a non-2xx. */
export async function adminFetch<T = Record<string, unknown>>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE" = "GET",
  body?: unknown,
): Promise<T> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new AdminRequestError("You're signed out. Sign in again.", 401);
  const res = await fetch(path, {
    method,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    details?: string[];
  };
  if (!res.ok) {
    const details = Array.isArray(json.details) ? json.details : [];
    throw new AdminRequestError(
      details.length > 0 ? details.join(" ") : json.error || `Request failed (${res.status})`,
      res.status,
      details,
    );
  }
  return json as T;
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong.";
}

// ─── Form pieces ─────────────────────────────────────────────────────────────

export function Field({
  label,
  hint,
  optional,
  children,
  className = "",
}: {
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="flex items-baseline gap-1.5 text-xs font-medium text-slate-300">
        {label}
        {optional && <span className="font-normal text-slate-500">optional</span>}
      </span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

/** Folded section for optional fields. Closed by default. */
export function MoreOptions({
  label = "More options",
  summary,
  defaultOpen = false,
  children,
}: {
  label?: string;
  summary?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className="rounded-xl border border-slate-800">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm text-slate-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40 rounded-xl"
      >
        <span>
          {label}
          {!open && summary && <span className="ml-2 text-xs text-slate-500">{summary}</span>}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id={id} className="space-y-4 border-t border-slate-800 px-3 pb-3 pt-3">
          {children}
        </div>
      )}
    </div>
  );
}

/** A row of pill buttons for picking one value. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40 ${
              active
                ? "border-[#00C8DC]/60 bg-[#00C8DC]/15 text-[#00C8DC]"
                : "border-slate-700 text-slate-400 hover:border-slate-500 hover:text-slate-200"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── Buttons ─────────────────────────────────────────────────────────────────

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const BUTTON: Record<ButtonVariant, string> = {
  primary: "bg-[#00C8DC] text-slate-950 hover:bg-[#33d6e6] font-semibold",
  secondary: "border border-slate-700 text-slate-200 hover:border-slate-500 hover:bg-slate-800/60",
  ghost: "text-slate-400 hover:text-white hover:bg-slate-800/60",
  danger: "border border-rose-500/40 text-rose-300 hover:bg-rose-500/10",
};

export function Button({
  variant = "secondary",
  busy,
  disabled,
  children,
  className = "",
  ...rest
}: {
  variant?: ButtonVariant;
  busy?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/50 disabled:cursor-not-allowed disabled:opacity-50 ${BUTTON[variant]} ${className}`}
      {...rest}
    >
      {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

/** A button that asks "Sure?" inline before running a destructive action. */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  variant = "danger",
  busy,
  disabled,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  variant?: ButtonVariant;
  busy?: boolean;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <Button variant={variant === "danger" ? "ghost" : variant} disabled={disabled} onClick={() => setArmed(true)}>
        {label}
      </Button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <Button variant={variant} busy={busy} onClick={onConfirm}>
        {confirmLabel}
      </Button>
      <Button variant="ghost" onClick={() => setArmed(false)} disabled={busy}>
        Keep
      </Button>
    </span>
  );
}

// ─── Feedback ────────────────────────────────────────────────────────────────

export function Notice({ tone, children }: { tone: "error" | "warning" | "success" | "info"; children: ReactNode }) {
  const cls = {
    error: "border-rose-500/30 bg-rose-500/10 text-rose-200",
    warning: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    success: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
    info: "border-slate-700 bg-slate-800/40 text-slate-300",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-sm ${cls}`}>
      {children}
    </div>
  );
}

export function Chip({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "cyan" | "amber" | "emerald" | "rose" | "sky" }) {
  const cls = {
    slate: "border-slate-700 text-slate-400",
    cyan: "border-[#00C8DC]/40 bg-[#00C8DC]/10 text-[#00C8DC]",
    amber: "border-amber-400/30 bg-amber-400/10 text-amber-300",
    emerald: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
    rose: "border-rose-400/30 bg-rose-400/10 text-rose-300",
    sky: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  }[tone];
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cls}`}>
      {children}
    </span>
  );
}

export function SectionTitle({ children, count, action }: { children: ReactNode; count?: number; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
        {children}
        {count !== undefined && <span className="ml-1.5 text-slate-600">{count}</span>}
      </h3>
      {action}
    </div>
  );
}

// ─── Sheet ───────────────────────────────────────────────────────────────────

/**
 * A panel for one record: slides in from the right on desktop, up from the bottom on mobile.
 * Esc or the backdrop closes it.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-stretch md:justify-end">
      <div aria-hidden className="absolute inset-0 cursor-pointer bg-slate-950/70 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className="relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-slate-800 bg-[#0D1524] shadow-2xl focus:outline-none md:max-h-none md:w-[34rem] md:rounded-none md:rounded-l-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-800 px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-white">{title}</h2>
            {subtitle && <div className="mt-0.5 text-xs text-slate-400">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>
        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
