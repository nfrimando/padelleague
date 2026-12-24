"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { SurveyChoice } from "@/lib/assessment/survey";
import type { AssessmentKind } from "@/lib/assessment/resolve";

type PublicAnchor = {
  player_id: number;
  name: string | null;
  nickname: string | null;
  image_link: string | null;
};

type SubjectInfo = {
  name: string | null;
  nickname: string | null;
  image_link: string | null;
};

type Recap = { better: number; worse: number; same: number; total: number };

type Phase =
  | { kind: "loading" }
  | { kind: "question"; anchor: PublicAnchor; questionNumber: number; maxQuestions: number }
  | { kind: "done"; recap: Recap }
  | { kind: "error"; message: string };

async function authHeader(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

function Avatar({ player, ring }: { player: { name: string | null; image_link: string | null }; ring: string }) {
  const initial = (player.name ?? "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden border-2 ${ring} bg-[#1a2540] flex items-center justify-center shrink-0`}>
      {player.image_link ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={player.image_link} alt={player.name ?? "Player"} className="w-full h-full object-cover" />
      ) : (
        <span className="text-xl font-black text-white/70">{initial}</span>
      )}
    </div>
  );
}

/**
 * The comparison survey a rater takes for one assessment (a new applicant or a recalibration).
 * Mount it only while open. The server picks every question and never returns a rating.
 */
export function SurveyModal({
  onClose,
  assessmentId,
  kind,
  subject,
  onCompleted,
}: {
  onClose: () => void;
  assessmentId: number;
  kind: AssessmentKind;
  subject: SubjectInfo;
  onCompleted: () => void;
}) {
  const subjectName = subject.nickname ?? subject.name ?? "this player";
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [busy, setBusy] = useState(false);

  // The parent mounts this component only while the survey is open, so locking the
  // body scroll on mount and starting the survey in a single mount-effect avoids any
  // synchronous setState-in-effect reset cycles.
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const post = useCallback(
    async (payload: Record<string, unknown>) => {
      const headers = await authHeader();
      const res = await fetch(`/api/assessments/${assessmentId}/survey`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      return { ok: res.ok, json } as { ok: boolean; json: Record<string, unknown> };
    },
    [assessmentId],
  );

  const applyResult = useCallback((ok: boolean, json: Record<string, unknown>) => {
    if (!ok) {
      setPhase({ kind: "error", message: (json.error as string) ?? "Something went wrong." });
      return;
    }
    if (json.done) {
      setPhase({ kind: "done", recap: (json.recap as Recap) ?? { better: 0, worse: 0, same: 0, total: 0 } });
      return;
    }
    const question = json.question as { anchorPlayer: PublicAnchor } | undefined;
    if (!question?.anchorPlayer) {
      setPhase({ kind: "error", message: "Unexpected response from the server." });
      return;
    }
    setPhase({
      kind: "question",
      anchor: question.anchorPlayer,
      questionNumber: (json.questionNumber as number) ?? 1,
      maxQuestions: (json.maxQuestions as number) ?? 10,
    });
  }, []);

  // Start (or resume) the survey once, when the modal mounts.
  useEffect(() => {
    void (async () => {
      const { ok, json } = await post({ action: "start" });
      applyResult(ok, json);
    })();
  }, [post, applyResult]);

  async function answer(choice: SurveyChoice) {
    if (phase.kind !== "question" || busy) return;
    setBusy(true);
    const { ok, json } = await post({
      action: "answer",
      anchorPlayerId: phase.anchor.player_id,
      choice,
    });
    setBusy(false);
    applyResult(ok, json);
  }

  function handleDone() {
    onCompleted();
    onClose();
  }

  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Compare players">
      <div className="flex min-h-full items-end justify-center sm:items-center sm:p-4">
        <div className="fixed inset-0 bg-black/60 cursor-pointer" onClick={onClose} aria-hidden="true" />
        <div className="relative w-full max-w-lg bg-[#162032] border border-[#687FA3]/20 rounded-t-2xl sm:rounded-2xl shadow-2xl px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#00C8DC] mb-0.5">
                {kind === "applicant" ? "New member" : "Recalibration"}
              </p>
              <h2 className="text-base font-black text-white">Compare players</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="-m-2 p-2 text-white/40 hover:text-white transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>

          {phase.kind === "loading" && (
            <div className="py-10 flex items-center justify-center">
              <div className="w-6 h-6 border-2 border-[#00C8DC] border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {phase.kind === "error" && (
            <div className="space-y-4">
              <div className="bg-red-500/5 border border-red-500/20 rounded-xl px-4 py-3">
                <p className="text-sm text-red-300 leading-relaxed">{phase.message}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full bg-[#1a2540] hover:bg-[#1e2d50] border border-[#687FA3]/20 text-white/70 font-black py-2.5 px-4 rounded-xl text-sm transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          )}

          {phase.kind === "question" && (() => {
            const anchorName = phase.anchor.nickname ?? phase.anchor.name ?? "this player";
            const choiceBtn =
              "min-h-12 py-3 px-3 rounded-xl border bg-[#0E1523]/40 font-bold text-sm leading-tight transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
            return (
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <p className="text-[11px] text-[#687FA3]">
                    Player {phase.questionNumber} of up to {phase.maxQuestions}
                  </p>
                  <div className="h-1 overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full rounded-full bg-[#00C8DC] transition-all"
                      style={{ width: `${Math.min(100, ((phase.questionNumber - 1) / phase.maxQuestions) * 100)}%` }}
                    />
                  </div>
                </div>

                {/* The two players, side by side at every width */}
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div className="flex min-w-0 flex-col items-center gap-2 text-center">
                    <Avatar player={{ name: subjectName, image_link: subject.image_link }} ring="border-[#00C8DC]/60" />
                    <div className="min-w-0 max-w-full">
                      <p className="truncate text-sm font-bold text-white leading-tight">{subjectName}</p>
                      <p className="text-[10px] font-black uppercase tracking-widest text-[#00C8DC]/80">Being rated</p>
                    </div>
                  </div>

                  <span className="text-xs font-black uppercase tracking-widest text-[#687FA3]">vs</span>

                  <div className="flex min-w-0 flex-col items-center gap-2 text-center">
                    <Avatar player={{ name: anchorName, image_link: phase.anchor.image_link }} ring="border-white/15" />
                    <div className="min-w-0 max-w-full">
                      <p className="truncate text-sm font-bold text-white leading-tight">{anchorName}</p>
                      {phase.anchor.name && phase.anchor.nickname && phase.anchor.name !== phase.anchor.nickname ? (
                        <p className="truncate text-[11px] text-[#687FA3]">{phase.anchor.name}</p>
                      ) : (
                        <p className="text-[10px] font-black uppercase tracking-widest text-[#687FA3]">Compare to</p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="relative space-y-2">
                  <p className="text-sm text-white/80 text-center leading-relaxed">
                    Who would usually win a match between them?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => answer("better")}
                      className={`${choiceBtn} border-emerald-500/40 hover:border-emerald-400/80 hover:bg-emerald-500/10 text-emerald-200`}
                    >
                      {subjectName}
                      <span className="block text-[11px] font-semibold text-emerald-200/60">is better</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => answer("worse")}
                      className={`${choiceBtn} border-rose-500/40 hover:border-rose-400/80 hover:bg-rose-500/10 text-rose-200`}
                    >
                      {anchorName}
                      <span className="block text-[11px] font-semibold text-rose-200/60">is better</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => answer("relatively_same")}
                    className={`${choiceBtn} w-full border-[#687FA3]/40 hover:border-[#687FA3]/70 hover:bg-white/5 text-white/80`}
                  >
                    About the same
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => answer("dont_know")}
                    className="w-full py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-widest text-[#687FA3] hover:text-white border border-transparent hover:border-white/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    I don&apos;t know {anchorName}
                  </button>

                  {busy && (
                    <div className="absolute inset-0 flex items-center justify-center bg-[#162032]/60 rounded-xl">
                      <div className="w-5 h-5 border-2 border-[#00C8DC] border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {phase.kind === "done" && (
            <div className="space-y-4">
              <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl px-4 py-4 text-center space-y-1">
                <p className="text-sm font-black text-emerald-300">Assessment recorded ✓</p>
                <p className="text-xs text-white/70 leading-relaxed">
                  Thanks — your comparisons have been recorded.
                  {phase.recap.total > 0 && (
                    <>
                      {" "}You rated {subjectName} better than{" "}
                      <strong>{phase.recap.better}</strong>, worse than{" "}
                      <strong>{phase.recap.worse}</strong>
                      {phase.recap.same > 0 && (
                        <>
                          , and about the same as <strong>{phase.recap.same}</strong>
                        </>
                      )}{" "}
                      of the players shown.
                    </>
                  )}
                </p>
                <p className="text-[11px] text-[#687FA3] leading-relaxed">
                  The admins combine everyone&apos;s comparisons. The resulting rating stays hidden from raters.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDone}
                className="w-full bg-[#00C8DC] hover:bg-white text-[#0E1523] font-black py-3.5 px-4 rounded-xl text-base transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
