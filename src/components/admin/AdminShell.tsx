"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { checkIsAdmin } from "@/lib/adminCheck";
import { useAdminPlayerClaims } from "@/lib/useAdminPlayerClaims";
import { CourtsTab } from "./courts/CourtsTab";
import { EventsTab } from "./events/EventsTab";
import { MatchesTab } from "./matches/MatchesTab";
import { PlayersTab } from "./players/PlayersTab";
import { RequestsTab } from "./requests/RequestsTab";
import { useAdminAssessments } from "./requests/useAdminAssessments";
import { Button } from "./ui";

export type AdminTab = "matches" | "players" | "events" | "courts" | "requests";

const TABS: { value: AdminTab; label: string }[] = [
  { value: "matches", label: "Matches" },
  { value: "players", label: "Players" },
  { value: "events", label: "Events" },
  { value: "courts", label: "Courts" },
  { value: "requests", label: "Requests" },
];

// Old ?tab= values (emails, the event page's "Manage in admin" link, bookmarks).
const LEGACY_TABS: Record<string, AdminTab> = {
  SCHEDULE_MATCH: "matches",
  COMPLETE_MATCH: "matches",
  UPDATE_MATCH: "matches",
  REVISE_SCORE: "matches",
  CREATE: "players",
  EDIT: "players",
  MEMBERS: "requests",
  EVENTS: "events",
  COURTS: "courts",
};

export function parseAdminTab(raw: string | null): AdminTab {
  if (!raw) return "matches";
  if (raw in LEGACY_TABS) return LEGACY_TABS[raw];
  const lower = raw.toLowerCase();
  return (TABS.map((t) => t.value) as string[]).includes(lower) ? (lower as AdminTab) : "matches";
}

type AuthState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "not-admin"; email: string }
  | { status: "admin"; email: string };

function useAdminAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  useEffect(() => {
    let active = true;
    const resolve = async (user: { id: string; email?: string | null } | null | undefined) => {
      if (!user) {
        if (active) setState({ status: "signed-out" });
        return;
      }
      const isAdmin = await checkIsAdmin(supabase, user.id);
      if (!active) return;
      setState(isAdmin ? { status: "admin", email: user.email ?? "" } : { status: "not-admin", email: user.email ?? "" });
    };
    void supabase.auth.getUser().then(({ data }) => resolve(data.user));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => void resolve(session?.user));
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return state;
}

/** /admin: sign-in gate, then Matches · Players · Events · Courts · Requests (with a count when any are pending). */
export function AdminShell() {
  const auth = useAdminAuth();

  if (auth.status === "loading") {
    return <div className="flex flex-1 items-center justify-center text-sm text-slate-400">Checking access…</div>;
  }
  if (auth.status === "signed-out") {
    return (
      <Gate title="Admin" body="Sign in with Google to manage the league.">
        <Button
          variant="primary"
          className="w-full"
          onClick={() =>
            void supabase.auth.signInWithOAuth({
              provider: "google",
              options: { redirectTo: `${window.location.origin}/admin`, queryParams: { prompt: "select_account" } },
            })
          }
        >
          Continue with Google
        </Button>
      </Gate>
    );
  }
  if (auth.status === "not-admin") {
    return (
      <Gate title="Not an admin" body={`${auth.email} doesn't have admin access.`}>
        <Button
          className="w-full"
          onClick={() => void supabase.auth.signOut().finally(() => window.location.replace("/"))}
        >
          Sign out
        </Button>
      </Gate>
    );
  }
  return <AdminWorkspace />;
}

function Gate({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
        <div>
          <h1 className="text-xl font-bold text-white">{title}</h1>
          <p className="mt-1 text-sm text-slate-400">{body}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Member-posted scores the other team disputed: they need an admin. Rechecked on tab change. */
function useDisputedScoreCount(tab: string): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let active = true;
    void supabase
      .from("match_reports")
      .select("id", { count: "exact", head: true })
      .eq("status", "disputed")
      .then(({ count: n }) => active && setCount(n ?? 0));
    return () => {
      active = false;
    };
  }, [tab]);
  return count;
}

function AdminWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = parseAdminTab(searchParams.get("tab"));

  const claims = useAdminPlayerClaims(true);
  const assessments = useAdminAssessments();
  const pendingClaims = claims.claims.filter((c) => c.status === "pending");
  const pending = pendingClaims.length + assessments.assessments.length;
  const disputed = useDisputedScoreCount(tab);
  const assessmentParam = Number(searchParams.get("assessment"));
  const openAssessmentId = Number.isInteger(assessmentParam) && assessmentParam > 0 ? assessmentParam : null;
  const setOpenAssessment = (id: number | null) =>
    router.replace(id ? `/admin?tab=requests&assessment=${id}` : "/admin?tab=requests", { scroll: false });

  // Normalise legacy/odd ?tab= values once, keeping other params (e.g. ?venue= for Courts).
  useEffect(() => {
    const raw = searchParams.get("tab");
    if (raw && raw !== tab) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("tab", tab);
      router.replace(`/admin?${params.toString()}`);
    }
  }, [searchParams, tab, router]);

  const go = (next: AdminTab) => router.push(`/admin?tab=${next}`);

  return (
    <div className="flex flex-1 flex-col">
      <nav
        aria-label="Admin sections"
        className="border-b border-slate-800 bg-[#0A101C]"
      >
        <div className="mx-auto flex max-w-5xl items-center gap-1 overflow-x-auto px-4">
          <span className="mr-3 hidden text-[11px] font-bold uppercase tracking-widest text-slate-500 sm:block">Admin</span>
          {TABS.map((t) => {
            const active = t.value === tab;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => go(t.value)}
                aria-current={active ? "page" : undefined}
                className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40 ${
                  active ? "border-[#00C8DC] text-white" : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                {t.label}
                {t.value === "matches" && disputed > 0 && (
                  <span className="rounded-full bg-rose-400 px-1.5 text-[10px] font-black text-slate-950" title="Disputed scores">{disputed}</span>
                )}
                {t.value === "requests" && pending > 0 && (
                  <span className="rounded-full bg-[#00C8DC] px-1.5 text-[10px] font-black text-slate-950">{pending}</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {tab === "matches" && <MatchesTab />}
        {tab === "players" && <PlayersTab />}
        {tab === "events" && <EventsTab />}
        {tab === "courts" && <CourtsTab enabled />}
        {tab === "requests" && (
          <RequestsTab
            claims={claims.claims}
            assessments={assessments.assessments}
            loading={claims.loading || assessments.loading}
            openAssessmentId={openAssessmentId}
            onOpenAssessment={setOpenAssessment}
            onChanged={() => {
              void claims.reload();
              void assessments.reload();
            }}
          />
        )}
      </main>
    </div>
  );
}
