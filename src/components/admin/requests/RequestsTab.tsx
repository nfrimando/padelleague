"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { AdminPlayerClaim } from "@/lib/useAdminPlayerClaims";
import { MIN_APPLICANT_RATINGS } from "@/lib/assessment/resolve";
import { Button, Chip, Notice, SectionTitle, adminFetch, errorMessage } from "../ui";
import { AssessmentSheet } from "./AssessmentSheet";
import type { AdminAssessment } from "./useAdminAssessments";

function when(iso: string): string {
  return new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * Admin › Requests: pending profile claims (someone says "that player is me"), membership
 * applications from /join and recalibration requests. Applications and recalibrations are peer
 * assessments: raters compare the player on /assess/[id], and the admin decides in a sheet.
 * Only shown in the nav while something is waiting.
 */
export function RequestsTab({
  claims,
  assessments,
  loading,
  openAssessmentId,
  onOpenAssessment,
  onChanged,
}: {
  claims: AdminPlayerClaim[];
  assessments: AdminAssessment[];
  loading: boolean;
  openAssessmentId: number | null;
  onOpenAssessment: (id: number | null) => void;
  onChanged: () => void;
}) {
  const [flash, setFlash] = useState<string | null>(null);
  const pendingClaims = claims.filter((c) => c.status === "pending");
  const pendingApps = assessments.filter((a) => a.kind === "applicant");
  const pendingRecals = assessments.filter((a) => a.kind === "recalibration");

  const done = (message?: string) => {
    if (message) setFlash(message);
    onChanged();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-white">Requests</h2>
        <p className="text-xs text-slate-400">
          {loading ? "Loading…" : `${pendingClaims.length + assessments.length} waiting for you`}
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
          The members they named rate them by comparing them with players they know. Approve once{" "}
          {MIN_APPLICANT_RATINGS} have rated, or set a rating yourself.
        </p>
        {pendingApps.length === 0 ? (
          <Empty>No applications waiting.</Empty>
        ) : (
          <ul className="space-y-2">
            {pendingApps.map((a) => (
              <AssessmentRow key={a.id} item={a} onOpen={() => onOpenAssessment(a.id)} />
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <SectionTitle count={pendingRecals.length}>Recalibration requests</SectionTitle>
        <p className="text-xs text-slate-500">
          A member asked for their rating to be re-assessed. Add raters from the suggestions (their frequent partners and opponents), then keep or update it.
        </p>
        {pendingRecals.length === 0 ? (
          <Empty>No recalibrations waiting.</Empty>
        ) : (
          <ul className="space-y-2">
            {pendingRecals.map((a) => (
              <AssessmentRow key={a.id} item={a} onOpen={() => onOpenAssessment(a.id)} />
            ))}
          </ul>
        )}
      </section>

      <AssessmentSheet assessmentId={openAssessmentId} onClose={() => onOpenAssessment(null)} onChanged={done} />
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

function AssessmentRow({ item, onOpen }: { item: AdminAssessment; onOpen: () => void }) {
  const name = item.subject.nickname ?? item.subject.name ?? "Unknown";
  const needed = item.kind === "applicant" ? MIN_APPLICANT_RATINGS : 1;
  const ready = item.rated_count >= needed;
  const detail =
    item.kind === "applicant"
      ? [item.subject.email, item.subject.contact].filter(Boolean).join(" · ")
      : item.rating_at_request != null
        ? `at ${Number(item.rating_at_request).toFixed(2)}`
        : "";

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-800 p-3 text-left transition-colors hover:border-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40 sm:p-4"
      >
        <span className="min-w-0 text-sm">
          <span className="block truncate text-white">
            <span className="font-semibold">{name}</span>
            {item.subject.name && item.subject.nickname && item.subject.name !== item.subject.nickname && (
              <span className="text-slate-400"> · {item.subject.name}</span>
            )}
          </span>
          <span className="block truncate text-xs text-slate-500">
            {[detail, `since ${when(item.requested_at)}`].filter(Boolean).join(" · ")}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <Chip tone={ready ? "emerald" : "amber"}>
            {item.rated_count}/{item.rater_count} rated
          </Chip>
          {item.computed_average != null && (
            <span className="hidden font-mono text-xs text-slate-300 sm:inline">{Number(item.computed_average).toFixed(2)}</span>
          )}
          <ChevronRight className="h-4 w-4 text-slate-500" />
        </span>
      </button>
    </li>
  );
}
