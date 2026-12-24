"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { SurveyTrail, answeredCount } from "@/components/assessment/SurveyTrail";
import { MIN_APPLICANT_RATINGS, averageRating, parseRating, type AssessmentKind } from "@/lib/assessment/resolve";
import type { SurveyState } from "@/lib/assessment/survey";
import { PlayerPicker } from "../matches/PlayerPicker";
import { usePlayerOptions } from "../useAdminLookups";
import { AssessmentShareLink } from "./AssessmentShareLink";
import {
  Button,
  Chip,
  ConfirmButton,
  Field,
  MoreOptions,
  Notice,
  SectionTitle,
  Segmented,
  Sheet,
  adminFetch,
  errorMessage,
  inputCls,
} from "../ui";

type Rater = {
  id: number;
  rater_player_id: number;
  rating: number | null;
  notes: string | null;
  survey_answers: SurveyState | null;
  invited: boolean;
  submitted_at: string | null;
  player: {
    player_id: number;
    name: string | null;
    nickname: string | null;
    has_account?: boolean;
    phone_country_code?: string | null;
    phone_number?: string | null;
  } | null;
};

type Detail = {
  assessment: {
    id: number;
    kind: AssessmentKind;
    status: string;
    player_id: number | null;
    rating_at_request: number | null;
    requestor_notes: string | null;
    requested_at: string;
  };
  subject: {
    name: string | null;
    nickname: string | null;
    email: string | null;
    contact: string | null;
    submitted_by?: string | null;
  } | null;
  currentRating: number | null;
  existingPlayer: { player_id: number; name: string | null; nickname: string | null } | null;
  possibleMatches?: { player_id: number; name: string | null; nickname: string | null }[];
  raters: Rater[];
};

function when(iso: string): string {
  return new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" });
}

/**
 * One peer assessment: its raters (with their ratings and comparison trails), add / remove a
 * rater, record a rating by hand, then approve (applicant) or keep / update (recalibration).
 */
export function AssessmentSheet({
  assessmentId,
  onClose,
  onChanged,
}: {
  assessmentId: number | null;
  onClose: () => void;
  onChanged: (message?: string) => void;
}) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (assessmentId === null) return;
    try {
      setDetail(await adminFetch<Detail>(`/api/admin/assessments/${assessmentId}`));
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [assessmentId]);

  useEffect(() => {
    void (async () => {
      setDetail(null);
      await load();
    })();
  }, [load]);

  const refresh = async () => {
    await load();
    onChanged();
  };

  const open = assessmentId !== null;
  const a = detail?.assessment;
  const name = detail?.subject?.nickname ?? detail?.subject?.name ?? "…";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={a ? `${a.kind === "applicant" ? "Applicant" : "Recalibration"}: ${name}` : "Loading…"}
      subtitle={a ? `Requested ${when(a.requested_at)}` : undefined}
    >
      {error && <Notice tone="error">{error}</Notice>}
      {detail && a && (
        <div className="space-y-6">
          <Facts detail={detail} />
          {a.status === "pending" && <AssessmentShareLink id={a.id} kind={a.kind} name={name} />}
          <RatersSection detail={detail} onChanged={refresh} />
          {a.status === "pending" ? (
            <ResolveSection
              detail={detail}
              onDone={(message) => {
                onChanged(message);
                onClose();
              }}
            />
          ) : (
            <Notice tone="info">This is {a.status}.</Notice>
          )}
        </div>
      )}
    </Sheet>
  );
}

function Facts({ detail }: { detail: Detail }) {
  const { assessment: a, subject } = detail;
  return (
    <div className="space-y-2 text-sm">
      {subject?.name && subject?.nickname && subject.name !== subject.nickname && (
        <p className="text-slate-300">{subject.name}</p>
      )}
      {a.kind === "applicant" ? (
        <>
          <p className="text-xs text-slate-400">{[subject?.email, subject?.contact].filter(Boolean).join(" · ") || "No contact details"}</p>
          {subject?.submitted_by && (
            <p className="text-xs text-slate-400">Sent by {subject.submitted_by}, on their behalf</p>
          )}
        </>
      ) : (
        <p className="text-xs text-slate-400">
          Rating now <span className="font-mono text-slate-200">{detail.currentRating?.toFixed(2) ?? "—"}</span>
          {a.rating_at_request != null && (
            <>
              {" "}
              · at request <span className="font-mono">{Number(a.rating_at_request).toFixed(2)}</span>
            </>
          )}
          {a.player_id && (
            <a
              href={`/players/${a.player_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-2 inline-flex items-center gap-1 hover:text-[#00C8DC]"
            >
              Profile <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </p>
      )}
      {a.requestor_notes && (
        <p className="rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs leading-relaxed text-slate-300">
          “{a.requestor_notes}”
        </p>
      )}
      {detail.existingPlayer && (
        <Notice tone="warning">
          This email already belongs to {detail.existingPlayer.nickname ?? detail.existingPlayer.name}. Approving links
          the application to that player and keeps their rating.
        </Notice>
      )}
      {(detail.possibleMatches?.length ?? 0) > 0 && (
        <Notice tone="warning">
          Might already be in the league:{" "}
          {detail.possibleMatches!.map((p, i) => (
            <span key={p.player_id}>
              {i > 0 && ", "}
              <a
                href={`/players/${p.player_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline-offset-2 hover:underline"
              >
                {p.nickname ?? p.name}
                {p.name && p.nickname && p.name !== p.nickname ? ` (${p.name})` : ""}
              </a>
            </span>
          ))}
          , an unclaimed profile with the same name. If it&apos;s them, decline this and ask them to claim
          that profile on /join instead.
        </Notice>
      )}
    </div>
  );
}

function RatersSection({ detail, onChanged }: { detail: Detail; onChanged: () => Promise<void> }) {
  const { assessment: a, raters } = detail;
  const pending = a.status === "pending";
  const { options } = usePlayerOptions();
  const [adding, setAdding] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rated = raters.filter((r) => r.rating != null).length;
  const exclude = [...raters.map((r) => String(r.rater_player_id)), ...(a.player_id ? [String(a.player_id)] : [])];

  const add = async (playerId: string | null) => {
    if (!playerId) return;
    setBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/assessments/${a.id}/raters`, "POST", { player_id: Number(playerId) });
      if (playerId === adding) setAdding(null);
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3">
      <SectionTitle count={raters.length}>
        Raters · {rated} rated
      </SectionTitle>
      {raters.length === 0 ? (
        <p className="text-sm text-slate-500">No raters yet. Add someone who has played with them.</p>
      ) : (
        <ul className="space-y-2">
          {raters.map((r) => (
            <RaterRow key={r.id} assessmentId={a.id} rater={r} editable={pending} onChanged={onChanged} />
          ))}
        </ul>
      )}
      {pending && (
        <SuggestedRaters
          assessmentId={a.id}
          raterKey={raters.map((r) => r.rater_player_id).join(",")}
          onAdd={(playerId) => add(String(playerId))}
        />
      )}
      {pending && (
        <MoreOptions label="Someone else" defaultOpen={a.kind === "applicant"}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <PlayerPicker label="Add a rater" value={adding} options={options} exclude={exclude} onChange={setAdding} />
            </div>
            <Button variant="secondary" busy={busy} disabled={!adding} onClick={() => void add(adding)}>
              Add and email
            </Button>
          </div>
        </MoreOptions>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </section>
  );
}

type Suggestion = {
  player_id: number;
  name: string | null;
  nickname: string | null;
  with: number;
  against: number;
  last_played: string | null;
};

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

/**
 * Who knows this player's level: the members who played most with or against them lately
 * (`/suggestions`). One tap adds a rater and emails them. Reloads when the raters change.
 */
function SuggestedRaters({
  assessmentId,
  raterKey,
  onAdd,
}: {
  assessmentId: number;
  raterKey: string;
  onAdd: (playerId: number) => Promise<void>;
}) {
  const [list, setList] = useState<Suggestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const res = await adminFetch<{ suggestions: Suggestion[] }>(`/api/admin/assessments/${assessmentId}/suggestions`);
        if (live) {
          setList(res.suggestions);
          setError(null);
        }
      } catch (err) {
        if (live) setError(errorMessage(err));
      }
    })();
    return () => {
      live = false;
    };
  }, [assessmentId, raterKey]);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!list || list.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-400">Suggested: they played most with or against them lately.</p>
      <ul className="space-y-1.5">
        {list.map((s) => {
          const who = s.nickname ?? s.name ?? `Player #${s.player_id}`;
          const detail = [
            s.with > 0 && `${s.with} together`,
            s.against > 0 && `${s.against} against`,
            s.last_played && `last ${shortDate(s.last_played)}`,
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <li
              key={s.player_id}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 px-3 py-2"
            >
              <span className="min-w-0 text-sm">
                <span className="block truncate text-white">{who}</span>
                <span className="block truncate text-[11px] text-slate-500">{detail}</span>
              </span>
              <Button
                variant="secondary"
                busy={adding === s.player_id}
                disabled={adding !== null}
                onClick={() => {
                  setAdding(s.player_id);
                  void onAdd(s.player_id).finally(() => setAdding(null));
                }}
              >
                Add and email
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RaterRow({
  assessmentId,
  rater,
  editable,
  onChanged,
}: {
  assessmentId: number;
  rater: Rater;
  editable: boolean;
  onChanged: () => Promise<void>;
}) {
  const [showTrail, setShowTrail] = useState(false);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(rater.rating?.toFixed(2) ?? "");
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const who = rater.player?.nickname ?? rater.player?.name ?? `Player #${rater.rater_player_id}`;
  const answered = answeredCount(rater.survey_answers);
  const manual = rater.rating != null && rater.survey_answers?.status !== "complete";
  // No account: they can't rate on /assess, so the admin asks them and enters it here.
  const offline = rater.player?.has_account === false;
  const whatsapp =
    rater.player?.phone_number && rater.player.phone_country_code
      ? `https://wa.me/${rater.player.phone_country_code.replace(/\D/g, "")}${rater.player.phone_number.replace(/\D/g, "")}`
      : null;

  const call = async (kind: "save" | "remove", run: () => Promise<unknown>) => {
    setBusy(kind);
    setError(null);
    try {
      await run();
      setEditing(false);
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <li className="space-y-2 rounded-xl border border-slate-800 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-sm">
          <p className="truncate font-medium text-white">
            {who}
            {!rater.invited && <span className="ml-2 text-[11px] font-normal text-slate-500">community vote</span>}
          </p>
          {offline && rater.rating == null && (
            <p className="mt-1 text-xs leading-relaxed text-amber-300/80">
              No account: ask them for a rating
              {whatsapp ? (
                <>
                  {" "}
                  on{" "}
                  <a href={whatsapp} target="_blank" rel="noreferrer" className="underline hover:text-white">
                    WhatsApp
                  </a>
                </>
              ) : (
                " (no phone on file)"
              )}{" "}
              and enter it here.
            </p>
          )}
          {rater.notes && <p className="mt-1 text-xs leading-relaxed text-slate-400">{rater.notes}</p>}
          <div className="mt-1 flex flex-wrap gap-3 text-[11px]">
            {answered > 0 && (
              <button
                type="button"
                onClick={() => setShowTrail((v) => !v)}
                className="text-slate-400 hover:text-[#00C8DC]"
              >
                {showTrail ? "Hide comparisons" : `${answered} comparisons`}
              </button>
            )}
            {editable && !editing && (
              <button type="button" onClick={() => setEditing(true)} className="text-slate-400 hover:text-[#00C8DC]">
                {rater.rating != null ? "Edit rating" : "Enter rating"}
              </button>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {rater.rating != null ? (
            <span className="font-mono text-sm font-semibold text-sky-300">{rater.rating.toFixed(2)}</span>
          ) : (
            <Chip tone={rater.survey_answers?.status === "in_progress" ? "amber" : "slate"}>
              {rater.survey_answers?.status === "in_progress" ? "In progress" : offline ? "Ask offline" : "Waiting"}
            </Chip>
          )}
          {manual && <span className="text-[10px] text-slate-500">by hand</span>}
        </div>
      </div>
      {showTrail && rater.survey_answers && (
        <div className="border-t border-slate-800 pt-2">
          <SurveyTrail survey={rater.survey_answers} />
        </div>
      )}
      {editing && (
        <div className="flex flex-wrap items-end gap-2 border-t border-slate-800 pt-2">
          <Field label="Rating" hint="Use when they told you in person." className="w-32">
            <input
              autoFocus
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className={`${inputCls} font-mono`}
            />
          </Field>
          <Button
            variant="primary"
            busy={busy === "save"}
            disabled={parseRating(value) === null}
            onClick={() =>
              void call("save", () =>
                adminFetch(`/api/admin/assessments/${assessmentId}/raters/${rater.id}`, "PATCH", {
                  rating: parseRating(value),
                }),
              )
            }
          >
            Save
          </Button>
          {rater.rating != null && (
            <Button
              variant="ghost"
              disabled={!!busy}
              onClick={() =>
                void call("save", () =>
                  adminFetch(`/api/admin/assessments/${assessmentId}/raters/${rater.id}`, "PATCH", { rating: null }),
                )
              }
            >
              Clear
            </Button>
          )}
          <Button variant="ghost" disabled={!!busy} onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <span className="ml-auto">
            <ConfirmButton
              label="Remove rater"
              confirmLabel="Remove"
              busy={busy === "remove"}
              onConfirm={() =>
                void call("remove", () => adminFetch(`/api/admin/assessments/${assessmentId}/raters/${rater.id}`, "DELETE"))
              }
            />
          </span>
        </div>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}

function ResolveSection({ detail, onDone }: { detail: Detail; onDone: (message: string) => void }) {
  const { assessment: a } = detail;
  const name = detail.subject?.nickname ?? detail.subject?.name ?? "the player";
  const ratings = detail.raters.map((r) => r.rating);
  const average = averageRating(ratings);
  const rated = ratings.filter((r) => r != null).length;
  const [decision, setDecision] = useState<"updated" | "retained">("updated");
  const [override, setOverride] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<"resolve" | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const overrideValue = override.trim() === "" ? null : parseRating(override);
  const overrideInvalid = override.trim() !== "" && overrideValue === null;
  const applicant = a.kind === "applicant";
  const enoughForAverage = applicant ? rated >= MIN_APPLICANT_RATINGS : rated >= 1;
  const finalRating = overrideValue ?? (enoughForAverage ? average : null);
  const canResolve =
    !overrideInvalid && (applicant ? finalRating !== null : decision === "retained" || finalRating !== null);

  const run = async (kind: "resolve" | "cancel") => {
    setBusy(kind);
    setError(null);
    try {
      if (kind === "cancel") {
        await adminFetch(`/api/admin/assessments/${a.id}/cancel`, "POST", { admin_notes: notes });
        onDone(applicant ? `${name}'s application declined.` : `${name}'s recalibration cancelled.`);
      } else {
        const res = await adminFetch<{ linked_existing?: boolean }>(`/api/admin/assessments/${a.id}/resolve`, "POST", {
          decision: applicant ? undefined : decision,
          override: overrideValue,
          admin_notes: notes,
        });
        onDone(
          applicant
            ? res.linked_existing
              ? `${name} linked to their existing player.`
              : `${name} approved at ${finalRating?.toFixed(2)}.`
            : decision === "retained"
              ? `${name} keeps their rating.`
              : `${name} is now ${finalRating?.toFixed(2)}.`,
        );
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="space-y-4 border-t border-slate-800 pt-5">
      <SectionTitle>{applicant ? "Decide" : "Resolve"}</SectionTitle>
      <p className="text-sm text-slate-300">
        Average of {rated} rating{rated === 1 ? "" : "s"}:{" "}
        <span className="font-mono text-white">{average?.toFixed(2) ?? "—"}</span>
        {applicant && rated < MIN_APPLICANT_RATINGS && (
          <span className="text-slate-500"> (needs {MIN_APPLICANT_RATINGS}, or set one below)</span>
        )}
      </p>

      {!applicant && (
        <Segmented
          ariaLabel="Outcome"
          value={decision}
          onChange={setDecision}
          options={[
            { value: "updated", label: "Update rating" },
            { value: "retained", label: "Keep current" },
          ]}
        />
      )}

      {(applicant || decision === "updated") && (
        <MoreOptions label="Set the rating yourself" summary={overrideValue !== null ? overrideValue.toFixed(2) : undefined}>
          <Field label="Rating" hint="Overrides the average.">
            <input
              inputMode="decimal"
              value={override}
              onChange={(e) => setOverride(e.target.value)}
              placeholder={average?.toFixed(2) ?? "3.00"}
              className={`${inputCls} font-mono sm:w-40`}
            />
          </Field>
        </MoreOptions>
      )}

      <Field label="Note" optional>
        <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
      </Field>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ConfirmButton
          label={applicant ? "Decline" : "Cancel request"}
          confirmLabel={applicant ? "Decline application" : "Cancel request"}
          busy={busy === "cancel"}
          disabled={!!busy}
          onConfirm={() => void run("cancel")}
        />
        <Button variant="primary" busy={busy === "resolve"} disabled={!canResolve || !!busy} onClick={() => void run("resolve")}>
          {applicant
            ? `Approve${finalRating !== null ? ` at ${finalRating.toFixed(2)}` : ""}`
            : decision === "retained"
              ? "Keep current rating"
              : `Set to ${finalRating?.toFixed(2) ?? "…"}`}
        </Button>
      </div>
    </section>
  );
}
