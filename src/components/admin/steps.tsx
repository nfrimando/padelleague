"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, Check, Circle } from "lucide-react";
import { Button } from "./ui";

/**
 * The admin "checklist": a record is split into categories, each one filled and saved on its own.
 * Categories are a submenu with a status each, so it's clear what still needs filling in.
 *
 *  - done:     filled in
 *  - todo:     should be filled in (amber)
 *  - optional: nice to have, nothing missing
 *  - info:     nothing to fill (e.g. a status or a list), never counted
 */
export type StepStatus = "done" | "todo" | "optional" | "info";

export type Step<K extends string = string> = {
  key: K;
  label: string;
  status: StepStatus;
  /** Short note under the label, e.g. "2 courts" or "no cover". */
  note?: string;
  /** Has unsaved edits. */
  dirty?: boolean;
  /** Hidden from the menu (not applicable to this record). */
  hidden?: boolean;
};

/** Which step to open first: the first to-do, else the first step. */
export function firstStep<K extends string>(steps: Step<K>[], preferred?: K | null): K {
  const visible = steps.filter((s) => !s.hidden);
  if (preferred && visible.some((s) => s.key === preferred)) return preferred;
  return (visible.find((s) => s.status === "todo") ?? visible[0]).key;
}

/** The next step after `current`: the next to-do (wrapping round), else simply the next one. */
export function nextStep<K extends string>(steps: Step<K>[], current: K): Step<K> | null {
  const visible = steps.filter((s) => !s.hidden);
  const i = visible.findIndex((s) => s.key === current);
  const after = [...visible.slice(i + 1), ...visible.slice(0, Math.max(0, i))];
  return after.find((s) => s.status === "todo") ?? visible[i + 1] ?? null;
}

export function useStep<K extends string>(steps: Step<K>[], preferred?: K | null) {
  const [active, setActive] = useState<K>(() => firstStep(steps, preferred));
  // A step can disappear (e.g. Players once a result exists): fall back to the first one.
  const current = steps.some((s) => s.key === active && !s.hidden) ? active : firstStep(steps);
  return [current, setActive] as const;
}

/** Progress line + the category submenu. Wraps on small screens. */
export function StepNav<K extends string>({
  steps,
  active,
  onSelect,
}: {
  steps: Step<K>[];
  active: K;
  onSelect: (key: K) => void;
}) {
  const visible = steps.filter((s) => !s.hidden);
  const counted = visible.filter((s) => s.status === "done" || s.status === "todo");
  const done = counted.filter((s) => s.status === "done").length;
  const todo = counted.length - done;

  return (
    <div className="space-y-2.5">
      {counted.length > 0 && (
        <div className="flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800" aria-hidden>
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${todo === 0 ? "bg-emerald-400" : "bg-[#00C8DC]"}`}
              style={{ width: `${(done / counted.length) * 100}%` }}
            />
          </div>
          <span className="shrink-0 text-[11px] text-slate-400">
            {todo === 0 ? "All set" : `${todo} left to fill`}
          </span>
        </div>
      )}
      <nav aria-label="Categories" className="flex flex-wrap gap-1.5">
        {visible.map((s) => {
          const isActive = s.key === active;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => onSelect(s.key)}
              aria-current={isActive ? "step" : undefined}
              className={`group flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40 ${
                isActive
                  ? "border-[#00C8DC]/60 bg-[#00C8DC]/10"
                  : "border-slate-800 hover:border-slate-600 hover:bg-slate-800/40"
              }`}
            >
              <StatusIcon status={s.status} />
              <span className="min-w-0">
                <span className={`flex items-center gap-1.5 text-xs font-semibold ${isActive ? "text-white" : "text-slate-300"}`}>
                  {s.label}
                  {s.dirty && <span className="h-1.5 w-1.5 rounded-full bg-[#00C8DC]" aria-label="unsaved changes" />}
                </span>
                {s.note && <span className="block truncate text-[10px] text-slate-500">{s.note}</span>}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function StatusIcon({ status }: { status: StepStatus }) {
  if (status === "done") {
    return (
      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-400/90" aria-label="done">
        <Check className="h-3 w-3 text-slate-950" strokeWidth={3} />
      </span>
    );
  }
  if (status === "todo") {
    return (
      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-amber-400" aria-label="to fill">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
      </span>
    );
  }
  return <Circle className={`h-4 w-4 shrink-0 ${status === "info" ? "text-slate-600" : "text-slate-500"}`} strokeDasharray={status === "optional" ? "3 3" : undefined} aria-label={status} />;
}

/** One category's panel: a title, a line on what it's for, the fields, then its actions. */
export function StepPanel({
  title,
  intro,
  children,
  actions,
}: {
  title: string;
  intro?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-4 sm:p-5">
      <header>
        <h3 className="text-base font-bold text-white">{title}</h3>
        {intro && <p className="mt-0.5 text-xs text-slate-400">{intro}</p>}
      </header>
      {children}
      {actions && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">{actions}</div>}
    </section>
  );
}

/**
 * The usual actions for a category: Discard + Save when edited ("Save & next" when another
 * category is waiting), or a plain "Next" when there's nothing to save.
 */
export function StepActions({
  dirty,
  busy,
  blocker,
  message,
  next,
  onSave,
  onDiscard,
  onNext,
  saveLabel = "Save",
}: {
  dirty: boolean;
  busy?: boolean;
  blocker?: string | null;
  message?: { ok: boolean; text: string } | null;
  next: { label: string } | null;
  onSave: (thenNext: boolean) => void;
  onDiscard?: () => void;
  onNext: () => void;
  saveLabel?: string;
}) {
  return (
    <>
      {dirty && blocker ? (
        <span className="mr-auto text-xs text-slate-500">{blocker}</span>
      ) : message ? (
        <span className={`mr-auto text-xs ${message.ok ? "text-emerald-300" : "text-rose-300"}`}>{message.text}</span>
      ) : null}
      {dirty ? (
        <>
          {onDiscard && (
            <Button variant="ghost" onClick={onDiscard} disabled={busy}>
              Discard
            </Button>
          )}
          {next && (
            <Button busy={busy} disabled={!!blocker} onClick={() => onSave(false)}>
              {saveLabel}
            </Button>
          )}
          <Button variant="primary" busy={busy} disabled={!!blocker} onClick={() => onSave(!!next)}>
            {next ? (
              <>
                {saveLabel} &amp; next <ArrowRight className="h-3.5 w-3.5" />
              </>
            ) : (
              saveLabel
            )}
          </Button>
        </>
      ) : (
        next && (
          <Button onClick={onNext}>
            Next: {next.label} <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        )
      )}
    </>
  );
}
