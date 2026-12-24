"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Event } from "@/lib/types";
import { Button, Chip, ConfirmButton, Notice, SectionTitle, Segmented, adminFetch, errorMessage, inputCls } from "../ui";
import { ContactLinks, phoneOf } from "../contact";

type Payment = { id: string; status: string; method: string; amount: number; paid_at: string | null };

type Signup = {
  id: string;
  player_id: number | null;
  status: "applied" | "pending_payment" | "accepted" | "waitlisted" | "cancelled";
  pair_id: string | null;
  applicant_name: string | null;
  applicant_contact: string | null;
  applicant_email: string | null;
  created_at: string;
  player: {
    player_id: number;
    name: string | null;
    nickname: string | null;
    email: string | null;
    phone_country_code: string | null;
    phone_number: string | null;
  } | null;
  payments: Payment[] | null;
};

type Method = "gcash" | "cash" | "bank_transfer";
const METHODS: { value: Method; label: string }[] = [
  { value: "gcash", label: "GCash" },
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "Bank" },
];
const LAST_METHOD_KEY = "admin.payment.lastMethod";

function nameOf(s: Signup): string {
  return s.player?.nickname || s.player?.name || s.applicant_name || "Unknown";
}

function paidOf(s: Signup): Payment | null {
  return (s.payments ?? []).find((p) => p.status === "paid") ?? null;
}

/** "Approved" covers the legacy `pending_payment` (approved, not yet paid). */
function isApproved(s: Signup): boolean {
  return s.status === "accepted" || s.status === "pending_payment";
}

/**
 * Who signed up, with two independent marks per person: Approve (they're in) and Mark paid
 * (they paid the organizer). Pairs are listed together; approving one approves both.
 */
export function EventRoster({ event }: { event: Event }) {
  const [signups, setSignups] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCancelled, setShowCancelled] = useState(false);

  const reload = useCallback(async () => {
    try {
      const res = await adminFetch<{ signups: Signup[] }>(`/api/admin/signups?event_id=${event.event_id}`);
      setSignups(res.signups);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [event.event_id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const live = signups.filter((s) => s.status !== "cancelled");
  const cancelled = signups.filter((s) => s.status === "cancelled");
  const needsPayment = event.requires_payment !== false && !!event.registration_fee;

  // Pending approval first, then approved; pairs stay together.
  const groups = useMemo(() => {
    const byKey = new Map<string, Signup[]>();
    for (const s of live) {
      const key = s.pair_id ?? s.id;
      byKey.set(key, [...(byKey.get(key) ?? []), s]);
    }
    return Array.from(byKey.values()).sort(
      (a, b) =>
        Number(a.every(isApproved)) - Number(b.every(isApproved)) ||
        a[0].created_at.localeCompare(b[0].created_at),
    );
  }, [live]);

  const approved = live.filter(isApproved).length;
  const paid = live.filter((s) => paidOf(s)).length;

  return (
    <section className="space-y-3">
      <SectionTitle count={live.length}>Roster</SectionTitle>
      {!loading && live.length > 0 && (
        <p className="text-xs text-slate-400">
          {approved} approved · {live.length - approved} waiting
          {needsPayment && ` · ${paid} paid`}
        </p>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      {loading ? (
        <p className="text-sm text-slate-400">Loading signups…</p>
      ) : live.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-sm text-slate-500">
          No signups yet.
        </p>
      ) : (
        <ul className="divide-y divide-slate-800/70 rounded-xl border border-slate-800">
          {groups.map((group) => (
            <li key={group[0].pair_id ?? group[0].id} className="space-y-2 p-3">
              {group.length > 1 && <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">Pair</p>}
              {group.map((s, i) => (
                <SignupRow
                  key={s.id}
                  signup={s}
                  event={event}
                  needsPayment={needsPayment}
                  // A pair is approved or declined together, from its first row.
                  showStatusActions={i === 0}
                  pairSize={group.length}
                  onChanged={reload}
                />
              ))}
            </li>
          ))}
        </ul>
      )}
      {cancelled.length > 0 && (
        <button type="button" onClick={() => setShowCancelled((v) => !v)} className="text-xs text-slate-500 hover:text-white">
          {showCancelled ? "Hide" : "Show"} {cancelled.length} declined or withdrawn
        </button>
      )}
      {showCancelled && (
        <ul className="space-y-1 text-xs text-slate-500">
          {cancelled.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2">
              <span>{nameOf(s)}</span>
              <RestoreButton signup={s} onChanged={reload} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SignupRow({
  signup,
  event,
  needsPayment,
  showStatusActions,
  pairSize,
  onChanged,
}: {
  signup: Signup;
  event: Event;
  needsPayment: boolean;
  showStatusActions: boolean;
  pairSize: number;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [amount, setAmount] = useState(String(event.registration_fee ?? ""));
  const [method, setMethod] = useState<Method>(() => {
    const last = typeof window !== "undefined" ? window.localStorage.getItem(LAST_METHOD_KEY) : null;
    return METHODS.some((m) => m.value === last) ? (last as Method) : "gcash";
  });

  const payment = paidOf(signup);
  const approved = isApproved(signup);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      await onChanged();
      setPaying(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const setStatus = (status: "accepted" | "cancelled") =>
    run(status, () => adminFetch(`/api/admin/signups/${signup.id}`, "PATCH", { status }));

  const markPaid = () =>
    run("pay", async () => {
      window.localStorage.setItem(LAST_METHOD_KEY, method);
      await adminFetch(`/api/admin/signups/${signup.id}/payment`, "POST", { method, amount: Number(amount) });
    });

  const unmarkPaid = () => run("unpay", () => adminFetch(`/api/admin/signups/${signup.id}/payment`, "DELETE"));

  const amountValid = Number(amount) > 0;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm text-white">{signup.player?.name ? `${signup.player.name}` : nameOf(signup)}</span>
          <Chip tone={approved ? "emerald" : "amber"}>{approved ? "approved" : "waiting"}</Chip>
          {needsPayment &&
            (payment ? (
              <Chip tone="cyan">
                paid ₱{payment.amount} · {payment.method === "bank_transfer" ? "bank" : payment.method}
              </Chip>
            ) : (
              <Chip>unpaid</Chip>
            ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {showStatusActions && !approved && (
            <Button variant="primary" busy={busy === "accepted"} disabled={!!busy} onClick={() => void setStatus("accepted")}>
              {pairSize > 1 ? "Approve pair" : "Approve"}
            </Button>
          )}
          {needsPayment && !payment && !paying && (
            <Button disabled={!!busy} onClick={() => setPaying(true)}>
              Mark paid
            </Button>
          )}
          {payment && payment.method !== "paymongo" && (
            <ConfirmButton label="Undo paid" confirmLabel="Remove payment" variant="secondary" busy={busy === "unpay"} onConfirm={() => void unmarkPaid()} />
          )}
          {showStatusActions && (
            <ConfirmButton
              label={pairSize > 1 ? "Decline pair" : "Decline"}
              confirmLabel="Yes, decline"
              busy={busy === "cancelled"}
              onConfirm={() => void setStatus("cancelled")}
            />
          )}
        </div>
      </div>

      <ContactLinks
        phone={signup.player ? phoneOf(signup.player.phone_country_code, signup.player.phone_number) : signup.applicant_contact}
        email={signup.player?.email ?? signup.applicant_email}
      />

      {paying && (
        <div className="flex flex-col gap-2 rounded-lg border border-slate-800 p-2.5 sm:flex-row sm:items-center">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            ₱
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputCls} w-28 font-mono`} />
          </label>
          <Segmented ariaLabel="Payment method" value={method} options={METHODS} onChange={setMethod} />
          <span className="flex gap-1.5 sm:ml-auto">
            <Button variant="ghost" onClick={() => setPaying(false)} disabled={!!busy}>
              Cancel
            </Button>
            <Button variant="primary" busy={busy === "pay"} disabled={!amountValid || !!busy} onClick={() => void markPaid()}>
              Save
            </Button>
          </span>
        </div>
      )}
      {error && <p className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}

function RestoreButton({ signup, onChanged }: { signup: Signup; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      busy={busy}
      onClick={() => {
        setBusy(true);
        void adminFetch(`/api/admin/signups/${signup.id}`, "PATCH", { status: "applied" })
          .then(onChanged)
          .catch(() => undefined)
          .finally(() => setBusy(false));
      }}
    >
      Restore
    </Button>
  );
}
