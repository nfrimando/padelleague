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

const CHOICES: { choice: SurveyChoice; label: string; tone: string }[] = [
  {
    choice: "better",
    label: "Better",
    tone: "border-emerald-500/40 hover:border-emerald-400/80 hover:bg-emerald-500/10 text-emerald-200",
  },
  {
    choice: "worse",
    label: "Worse",
    tone: "border-rose-500/40 hover:border-rose-400/80 hover:bg-rose-500/10 text-rose-200",
  },
];

async function authHeader(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
}

function Avatar({ player, ring }: { player: { name: string | null; image_link: string | null }; ring: string }) {
  const initial = (player.name ?? "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <div className={`w-16 h-16 rounded-full overflow-hidden border-2 ${ring} bg-[#1a2540] flex items-center justify-center shrink-0`}>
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
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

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
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="fixed inset-0 bg-black/60 cursor-pointer" onClick={onClose} aria-hidden="true" />
        <div className="relative w-full max-w-lg bg-[#162032] border border-[#687FA3]/20 rounded-2xl shadow-2xl p-6 space-y-5">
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
              className="text-white/40 hover:text-white transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X size={16} />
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

          {phase.kind === "question" && (
            <div className="space-y-5">
              <p className="text-[11px] text-[#687FA3]">
                Player {phase.questionNumber} of up to {phase.maxQuestions}
              </p>

              {/* Two players, stacked on mobile */}
              <div className="relative flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-3">
                <div className="flex flex-col items-center gap-2 text-center">
                  <Avatar player={{ name: subjectName, image_link: subject.image_link }} ring="border-[#00C8DC]/60" />
                  <div>
                    <p className="text-sm font-bold text-white leading-tight">{subjectName}</p>
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#00C8DC]/80">Being rated</p>
                  </div>
                </div>

                <span className="text-xs font-black uppercase tracking-widest text-[#687FA3] py-1">vs</span>

                <div className="flex flex-col items-center gap-2 text-center">
                  <Avatar player={phase.anchor} ring="border-white/15" />
                  <div>
                    <p className="text-sm font-bold text-white leading-tight">{phase.anchor.name ?? "Player"}</p>
                    {phase.anchor.nickname ? (
                      <p className="text-[11px] text-[#687FA3]">{phase.anchor.nickname}</p>
                    ) : (
                      <p className="text-[10px] font-black uppercase tracking-widest text-[#687FA3]">Compare to</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="relative space-y-2">
                <p className="text-sm text-white/80 text-center leading-relaxed">
                  Compared to <strong>{phase.anchor.name ?? "this player"}</strong>,{" "}
                  <strong>{subjectName}</strong> is…
                </p>
                <p className="text-[11px] text-[#687FA3] text-center">
                  Who would usually win a match between them?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CHOICES.map((c) => (
                    <button
                      key={c.choice}
                      type="button"
                      disabled={busy}
                      onClick={() => answer(c.choice)}
                      className={`py-3 px-4 rounded-xl border ${c.tone} bg-[#0E1523]/40 font-bold text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => answer("relatively_same")}
                  className="w-full py-3 px-4 rounded-xl border border-[#687FA3]/40 hover:border-[#687FA3]/70 hover:bg-white/5 text-white/80 bg-[#0E1523]/40 font-bold text-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  About the same
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => answer("dont_know")}
                  className="w-full mt-1 py-2.5 px-4 rounded-xl text-xs font-bold uppercase tracking-widest text-[#687FA3] hover:text-white border border-transparent hover:border-white/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  I don&apos;t know this player
                </button>

                {busy && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#162032]/60 rounded-xl">
                    <div className="w-5 h-5 border-2 border-[#00C8DC] border-t-transparent rounded-full animate-spin" />
                  </div>
                )}
              </div>
            </div>
          )}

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
                className="w-full bg-[#00C8DC] hover:bg-white text-[#0E1523] font-black py-2.5 px-4 rounded-xl text-sm transition-colors cursor-pointer"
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
