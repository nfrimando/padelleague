"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { supabase } from "@/lib/supabase";

type OpenRequest = { id: number; kind: "applicant" | "recalibration"; nickname: string | null };

/**
 * "You've been asked to rate N players": the member's open peer-assessment requests, each linking
 * to /assess/[id]. Renders nothing when there are none.
 */
export default function RatingRequestsPrompt() {
  const [open, setOpen] = useState<OpenRequest[]>([]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch("/api/assessments", { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (!res.ok) return;
      const json = (await res.json()) as { open?: OpenRequest[] };
      if (!cancelled) setOpen(json.open ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (open.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[#00C8DC]/25 bg-[#00C8DC]/5 p-4">
      <p className="text-sm font-semibold text-white">
        You&apos;ve been asked to rate {open.length === 1 ? "a player" : `${open.length} players`}
      </p>
      <p className="mt-0.5 text-xs text-slate-400">It takes about a minute each, and your answers are anonymous.</p>
      <ul className="mt-3 space-y-1.5">
        {open.map((r) => (
          <li key={r.id}>
            <Link
              href={`/assess/${r.id}`}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-sm text-slate-200 transition-colors hover:border-[#00C8DC]/50 hover:text-white"
            >
              <span className="truncate">
                {r.nickname ?? "A player"}
                <span className="ml-2 text-xs text-slate-500">
                  {r.kind === "applicant" ? "new member" : "re-rating"}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
