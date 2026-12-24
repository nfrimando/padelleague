"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import type { AssessmentKind } from "@/lib/assessment/resolve";
import { Button } from "../ui";

/**
 * The /assess/[id] link for one assessment, to send to raters by chat: copy the link, or share a
 * ready message (native share sheet where the device has one). Only members added as raters can
 * open it, so the admin adds them first.
 */
export function AssessmentShareLink({ id, kind, name }: { id: number; kind: AssessmentKind; name: string }) {
  const [copied, setCopied] = useState<"link" | "message" | null>(null);
  const url = `${window.location.origin}/assess/${id}`;
  const message =
    kind === "applicant"
      ? `Can you help rate ${name}, who wants to join Padel League PH? You compare them with players you know, it takes 2 minutes: ${url}`
      : `${name} asked for their Padel League PH rating to be re-checked. Can you help? You compare them with players you know, it takes 2 minutes: ${url}`;
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  const copy = async (what: "link" | "message") => {
    try {
      await navigator.clipboard.writeText(what === "link" ? url : message);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard blocked: the link stays selectable in the box.
    }
  };

  const share = async () => {
    try {
      await navigator.share({ title: `Rate ${name}`, text: message });
    } catch {
      // Dismissed or unsupported: nothing to do.
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/40 p-3">
      <div className="flex items-center gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Assessment link"
          className="min-w-0 flex-1 truncate rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40"
        />
        <Button variant="secondary" onClick={() => void copy("link")} className="shrink-0">
          {copied === "link" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied === "link" ? "Copied" : "Copy"}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
        <span className="text-slate-500">Only the raters below can open it.</span>
        <button type="button" onClick={() => void copy("message")} className="text-slate-400 hover:text-[#00C8DC]">
          {copied === "message" ? "Message copied" : "Copy with a message"}
        </button>
        {canShare && (
          <button
            type="button"
            onClick={() => void share()}
            className="inline-flex items-center gap-1 text-slate-400 hover:text-[#00C8DC]"
          >
            <Share2 className="h-3 w-3" /> Share
          </button>
        )}
      </div>
    </div>
  );
}
