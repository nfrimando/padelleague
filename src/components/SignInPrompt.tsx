"use client";

import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SignInOptions from "@/components/SignInOptions";

type SignInPromptProps = {
  redirectTo: string;
  title?: string;
  message?: string;
  showJoinLink?: boolean;
};

// Inline sign-in UI for any page that gates content behind sign-in. Anchors
// both Google OAuth and EmailAuthForm to `redirectTo` so the visitor lands
// back on the page they were trying to reach, instead of a fixed default.
export default function SignInPrompt({
  redirectTo,
  title = "Sign In",
  message = "Sign in to access this page.",
  showJoinLink = true,
}: SignInPromptProps) {
  return (
    <div className="min-h-screen bg-[#0E1523] text-white flex flex-col">
      <SiteHeader />
      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm space-y-5">
          <header className="text-center space-y-1">
            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#00C8DC]">
              Members Only
            </p>
            <h1 className="text-xl font-black italic uppercase tracking-tighter">
              {title}
            </h1>
            <p className="text-white/50 text-sm">{message}</p>
          </header>

          <div className="bg-white/5 border border-white/10 rounded-2xl p-6 space-y-4">
            <SignInOptions redirectTo={redirectTo} />
          </div>

          {showJoinLink && (
            <p className="text-center text-xs text-white/40">
              New to the league?{" "}
              <Link
                href="/join"
                className="text-[#00C8DC] font-bold hover:underline"
              >
                Apply to join →
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
