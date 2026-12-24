"use client";

import { ChevronRight, Sparkles, UserCheck } from "lucide-react";
import type { ReactNode } from "react";

function Choice({
  icon,
  title,
  body,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-left transition-colors hover:border-[#00C8DC]/50 hover:bg-[#00C8DC]/[0.05] focus-visible:border-[#00C8DC] focus-visible:outline-none cursor-pointer"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#00C8DC]/10 text-[#00C8DC]">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold text-white">{title}</span>
        <span className="mt-0.5 block text-sm leading-relaxed text-[#8A9BB8]">{body}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-[#687FA3] transition-transform group-hover:translate-x-0.5 group-hover:text-white" />
    </button>
  );
}

/** The first screen of /join: played before (claim) or new (apply). */
export default function JoinChoice({
  onClaim,
  onNew,
  onFriend,
}: {
  onClaim: () => void;
  onNew: () => void;
  onFriend: () => void;
}) {
  return (
    <div className="space-y-3">
      <p className="px-1 text-base font-semibold text-white">Have you played a Padel League PH match before?</p>
      <Choice
        icon={<UserCheck className="h-5 w-5" />}
        title="Yes, I've played before"
        body="You already have a profile. Claim it to see your stats and sign up for events."
        onClick={onClaim}
      />
      <Choice
        icon={<Sparkles className="h-5 w-5" />}
        title="No, I'm new"
        body="Apply to join. It takes about two minutes."
        onClick={onNew}
      />
      <p className="px-1 pt-2 text-center text-sm text-[#8A9BB8]">
        Signing up someone else?{" "}
        <button type="button" onClick={onFriend} className="font-semibold text-[#00C8DC] hover:underline cursor-pointer">
          Apply for a friend
        </button>
      </p>
    </div>
  );
}
