"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CheckCircle2, Loader2, Lock } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import MembersOnlyGate from "@/components/MembersOnlyGate";
import { SurveyModal } from "@/components/assessment/SurveyModal";
import { supabase } from "@/lib/supabase";
import type { AssessmentKind, AssessmentStatus } from "@/lib/assessment/resolve";

type AssessmentView = {
  assessment: { id: number; kind: AssessmentKind; status: AssessmentStatus; requested_at: string; player_id: number | null };
  subject: { name: string | null; nickname: string | null; image_link: string | null };
  isAdmin: boolean;
  me: {
    notes: string | null;
    submitted_at: string | null;
    survey: { status: "in_progress" | "complete"; answeredCount: number } | null;
  } | null;
};

type State =
  | { stage: "loading" }
  | { stage: "error"; message: string }
  | { stage: "loaded"; data: AssessmentView };

async function authedFetch(path: string, init?: RequestInit) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
  });
}

/** /assess/[id]: a rater compares one player (a new applicant or a member being re-rated). */
export default function AssessPage() {
  return (
    <MembersOnlyGate>
      {() => <AssessView />}
    </MembersOnlyGate>
  );
}

function AssessView() {
  const { id } = useParams<{ id: string }>();
  const [state, setState] = useState<State>({ stage: "loading" });
  const [surveyOpen, setSurveyOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await authedFetch(`/api/assessments/${id}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setState({ stage: "error", message: (json.error as string) ?? `Something went wrong (${res.status}).` });
      return;
    }
    setState({ stage: "loaded", data: json as AssessmentView });
  }, [id]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  return (
    <div className="flex min-h-screen flex-col bg-[#0E1523] text-white">
      <SiteHeader />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {state.stage === "loading" && (
          <div className="flex justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-[#00C8DC]" />
          </div>
        )}
        {state.stage === "error" && (
          <div className="space-y-4 py-16 text-center">
            <p className="text-sm text-slate-300">{state.message}</p>
            <Link href="/dashboard" className="text-sm text-[#00C8DC] hover:underline">
              Back to your dashboard
            </Link>
          </div>
        )}
        {state.stage === "loaded" && (
          <Loaded data={state.data} onStart={() => setSurveyOpen(true)} onNotesSaved={load} />
        )}
      </main>
      {surveyOpen && state.stage === "loaded" && (
        <SurveyModal
          assessmentId={state.data.assessment.id}
          kind={state.data.assessment.kind}
          subject={state.data.subject}
          onClose={() => setSurveyOpen(false)}
          onCompleted={() => void load()}
        />
      )}
    </div>
  );
}

function Loaded({
  data,
  onStart,
  onNotesSaved,
}: {
  data: AssessmentView;
  onStart: () => void;
  onNotesSaved: () => Promise<void>;
}) {
  const { assessment, subject, me, isAdmin } = data;
  const name = subject.nickname ?? subject.name ?? "this player";
  const open = assessment.status === "pending";
  const done = me?.survey?.status === "complete" || !!me?.submitted_at;
  const inProgress = me?.survey?.status === "in_progress";
  const initial = name.trim().charAt(0).toUpperCase() || "?";

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-4">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#00C8DC]/50 bg-slate-800">
          {subject.image_link ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={subject.image_link} alt={name} className="h-full w-full object-cover" />
          ) : (
            <span className="text-xl font-black text-white/70">{initial}</span>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#00C8DC]">
            {assessment.kind === "applicant" ? "New member" : "Recalibration"}
          </p>
          <h1 className="truncate text-2xl font-black text-white">{name}</h1>
          {subject.name && subject.nickname && subject.name !== subject.nickname && (
            <p className="truncate text-sm text-slate-400">{subject.name}</p>
          )}
        </div>
      </header>

      {!me && isAdmin && (
        <div className="rounded-2xl border border-slate-800 p-4 text-sm text-slate-300">
          You&apos;re not a rater on this one.{" "}
          <Link href={`/admin?tab=requests&assessment=${assessment.id}`} className="text-[#00C8DC] hover:underline">
            Manage it in Admin › Requests
          </Link>
          .
        </div>
      )}

      {me && !open && (
        <div className="flex items-start gap-3 rounded-2xl border border-slate-800 p-4 text-sm text-slate-300">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
          <p>This is closed. Thanks for helping{done ? "" : ", even if you didn't get to it"}.</p>
        </div>
      )}

      {me && open && (
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
          {done ? (
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div className="space-y-1 text-sm">
                <p className="font-semibold text-white">Your rating is in</p>
                <p className="text-slate-400">
                  You can retake the comparisons until the admins close this. Only your latest answers count.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-white">
                {assessment.kind === "applicant"
                  ? `How does ${name} compare?`
                  : `Help re-rate ${name}`}
              </p>
              <p className="text-slate-400">
                You&apos;ll see up to 10 players. For each one, say whether {name} would usually beat them. Skip anyone
                you don&apos;t know. Your answers are anonymous, and the rating they produce stays hidden from you.
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={onStart}
            className="w-full rounded-xl bg-[#00C8DC] px-4 py-3 text-sm font-black text-[#0E1523] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/50"
          >
            {done ? "Retake the comparisons" : inProgress ? "Continue" : `Rate ${name}`}
          </button>
          <NotesField assessmentId={assessment.id} initial={me.notes} onSaved={onNotesSaved} />
        </section>
      )}
    </div>
  );
}

function NotesField({
  assessmentId,
  initial,
  onSaved,
}: {
  assessmentId: number;
  initial: string | null;
  onSaved: () => Promise<void>;
}) {
  const [notes, setNotes] = useState(initial ?? "");
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = (initial ?? "") !== notes.trim();

  const save = async () => {
    setStatus("saving");
    const res = await authedFetch(`/api/assessments/${assessmentId}`, {
      method: "PATCH",
      body: JSON.stringify({ notes }),
    });
    setStatus(res.ok ? "saved" : "error");
    if (res.ok) await onSaved();
  };

  return (
    <div className="space-y-2 border-t border-slate-800 pt-4">
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-slate-300">
          Note for the admins <span className="font-normal text-slate-500">optional</span>
        </span>
        <textarea
          value={notes}
          onChange={(e) => {
            setNotes(e.target.value);
            setStatus("idle");
          }}
          rows={3}
          maxLength={2000}
          placeholder="Anything that helps, e.g. how often you've played them."
          className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#00C8DC]/60 focus:outline-none focus:ring-2 focus:ring-[#00C8DC]/20"
        />
      </label>
      <div className="flex items-center justify-end gap-3">
        {status === "saved" && <span className="text-xs text-emerald-400">Saved</span>}
        {status === "error" && <span className="text-xs text-rose-300">Couldn&apos;t save. Try again.</span>}
        <button
          type="button"
          onClick={() => void save()}
          disabled={!dirty || status === "saving"}
          className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-200 transition-colors hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {status === "saving" ? "Saving…" : "Save note"}
        </button>
      </div>
    </div>
  );
}
