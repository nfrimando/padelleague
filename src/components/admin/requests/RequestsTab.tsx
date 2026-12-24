"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import type { AdminPlayerClaim } from "@/lib/useAdminPlayerClaims";
import type { AdminMembershipApplication } from "@/lib/useAdminMembershipApplications";
import { Button, Chip, Field, Notice, SectionTitle, adminFetch, errorMessage, inputCls } from "../ui";

function when(iso: string): string {
  return new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Admin › Requests: pending profile claims (someone says "that player is me") and membership
 * applications from /join. Only shown in the nav while something is waiting.
 */
export function RequestsTab({
  claims,
  applications,
  loading,
  onChanged,
}: {
  claims: AdminPlayerClaim[];
  applications: AdminMembershipApplication[];
  loading: boolean;
  onChanged: () => void;
}) {
  const [flash, setFlash] = useState<string | null>(null);
  const pendingClaims = claims.filter((c) => c.status === "pending");
  const pendingApps = applications.filter((a) => a.status === "registered");

  const done = (message: string) => {
    setFlash(message);
    onChanged();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">Requests</h2>
        <p className="text-xs text-slate-400">
          {loading ? "Loading…" : `${pendingClaims.length + pendingApps.length} waiting for you`}
        </p>
      </div>
      {flash && <Notice tone="success">{flash}</Notice>}

      <section className="space-y-2">
        <SectionTitle count={pendingClaims.length}>Profile claims</SectionTitle>
        <p className="text-xs text-slate-500">
          Approving links the person&apos;s sign-in email to the player, so they become a member.
        </p>
        {pendingClaims.length === 0 ? (
          <Empty>No claims waiting.</Empty>
        ) : (
          <ul className="space-y-2">
            {pendingClaims.map((c) => (
              <ClaimCard key={c.id} claim={c} onDone={done} />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <SectionTitle count={pendingApps.length}>New member applications</SectionTitle>
        <p className="text-xs text-slate-500">
          Referrers rate each applicant on their review page. Approving creates the player with the
          starting rating you set.
        </p>
        {pendingApps.length === 0 ? (
          <Empty>No applications waiting.</Empty>
        ) : (
          <ul className="space-y-2">
            {pendingApps.map((a) => (
              <ApplicationCard key={a.id} app={a} onDone={done} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-sm text-slate-500">{children}</p>;
}

function ClaimCard({ claim, onDone }: { claim: AdminPlayerClaim; onDone: (message: string) => void }) {
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const who = claim.claimed_by_name ?? claim.claimed_by_email;
  const player = claim.player ? `${claim.player.name}${claim.player.nickname ? ` “${claim.player.nickname}”` : ""}` : `Player #${claim.player_id}`;

  const review = async (approved: boolean) => {
    setBusy(approved ? "approve" : "reject");
    setError(null);
    try {
      await adminFetch(`/api/admin/player-claims/${claim.id}`, "PATCH", { approved });
      onDone(approved ? `${who} is now linked to ${player}.` : `Claim by ${who} rejected.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <li className="space-y-3 rounded-xl border border-slate-800 p-3 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 text-sm">
          <p className="text-white">
            <span className="font-semibold">{who}</span> says they are <span className="font-semibold">{player}</span>
          </p>
          <p className="truncate text-xs text-slate-500">
            {claim.claimed_by_email} · {when(claim.created_at)}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="ghost" busy={busy === "reject"} disabled={!!busy} onClick={() => void review(false)}>
            Reject
          </Button>
          <Button variant="primary" busy={busy === "approve"} disabled={!!busy} onClick={() => void review(true)}>
            Approve
          </Button>
        </div>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}

function ApplicationCard({ app, onDone }: { app: AdminMembershipApplication; onDone: (message: string) => void }) {
  const [mode, setMode] = useState<"idle" | "approve">("idle");
  const [rating, setRating] = useState("3.00");
  const [busy, setBusy] = useState<"approve" | "decline" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = app.applicant_name ?? "Applicant";
  const ratingNum = Number(rating);
  const ratingValid = rating.trim() !== "" && Number.isFinite(ratingNum) && ratingNum >= 0 && ratingNum <= 10;

  const approve = async () => {
    setBusy("approve");
    setError(null);
    try {
      await adminFetch(`/api/admin/membership-applications/${app.id}`, "PATCH", {
        approved: true,
        initialRating: ratingNum,
      });
      onDone(`${name} approved and added as a player.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const decline = async () => {
    setBusy("decline");
    setError(null);
    try {
      await adminFetch(`/api/admin/membership-applications/${app.id}`, "PATCH", { status: "cancelled" });
      onDone(`${name}'s application declined.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const assessed = app.rated_count >= 3;

  return (
    <li className="space-y-3 rounded-xl border border-slate-800 p-3 sm:p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 text-sm">
          <p className="text-white">
            <span className="font-semibold">{name}</span>
            {app.applicant_nickname && <span className="text-slate-400"> “{app.applicant_nickname}”</span>}
          </p>
          <p className="truncate text-xs text-slate-500">
            {[app.applicant_email, app.applicant_contact, `applied ${when(app.created_at)}`].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 flex items-center gap-2 text-xs">
            <Chip tone={assessed ? "emerald" : "amber"}>
              {app.rated_count}/{app.referrer_count} rated
            </Chip>
            <a
              href={`/recruit/${app.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-slate-400 hover:text-[#00C8DC]"
            >
              Review page <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </div>
        {mode === "idle" && (
          <div className="flex shrink-0 gap-2">
            <Button variant="ghost" busy={busy === "decline"} disabled={!!busy} onClick={() => void decline()}>
              Decline
            </Button>
            <Button variant="primary" onClick={() => setMode("approve")}>
              Approve…
            </Button>
          </div>
        )}
      </div>

      {mode === "approve" && (
        <div className="flex flex-col gap-3 border-t border-slate-800 pt-3 sm:flex-row sm:items-end">
          <Field
            label="Starting rating"
            hint="Use the referrers' average from the review page if they've rated."
            className="flex-1"
          >
            <input
              autoFocus
              inputMode="decimal"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className={`${inputCls} font-mono sm:w-40`}
            />
          </Field>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setMode("idle")} disabled={!!busy}>
              Back
            </Button>
            <Button variant="primary" busy={busy === "approve"} disabled={!ratingValid || !!busy} onClick={() => void approve()}>
              Approve {name.split(" ")[0]}
            </Button>
          </div>
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}
