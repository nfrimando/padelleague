import type { SurveyChoice, SurveyState } from "@/lib/assessment/survey";

const CHOICE_LABELS: Record<SurveyChoice, string> = {
  better: "Better",
  worse: "Worse",
  relatively_same: "About the same",
  dont_know: "Didn't know",
  // v1 surveys recorded a magnitude; kept so older trails still read.
  significantly_better: "Significantly better",
  slightly_better: "Slightly better",
  slightly_worse: "Slightly worse",
  significantly_worse: "Significantly worse",
};

/** Admin-only: the comparisons one rater answered, in order. */
export function SurveyTrail({ survey }: { survey: SurveyState }) {
  const answered = survey.questions.filter((q) => q.choice != null);
  if (answered.length === 0) {
    return <p className="text-xs italic text-slate-500">No comparisons answered yet.</p>;
  }
  return (
    <ol className="space-y-1.5">
      {answered.map((q) => (
        <li key={q.order} className="flex items-center justify-between gap-3 text-xs">
          <span className="truncate text-slate-300">
            {q.anchorPlayerNickname ?? q.anchorPlayerName ?? "Unknown player"}
            <span className="ml-1.5 font-mono text-slate-500">{q.anchorRating.toFixed(2)}</span>
          </span>
          <span className={`shrink-0 font-semibold ${q.choice === "dont_know" ? "text-slate-500" : "text-slate-200"}`}>
            {CHOICE_LABELS[q.choice as SurveyChoice] ?? q.choice}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function answeredCount(survey: SurveyState | null | undefined): number {
  return survey ? survey.questions.filter((q) => q.choice != null).length : 0;
}
