"use client";

import EmailAuthForm from "@/components/EmailAuthForm";
import { LegalConsentNote } from "@/components/LegalPage";
import { supabase } from "@/lib/supabase";

/**
 * Google + email sign-in, both returning to `redirectTo` (a path, e.g. "/join?path=claim").
 * Shared by `SignInPrompt`, the site header, /join and /reset-password.
 */
export default function SignInOptions({
  redirectTo,
  className,
  onSuccess,
}: {
  redirectTo: string;
  className?: string;
  /** Called after an email sign-in succeeds (e.g. to close a dropdown). */
  onSuccess?: () => void;
}) {
  async function handleGoogleSignIn() {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}${redirectTo}`,
        queryParams: { prompt: "select_account" },
      },
    });
  }

  return (
    <div className={className ?? "space-y-4"}>
      <button
        type="button"
        onClick={() => void handleGoogleSignIn()}
        className="w-full flex items-center justify-center gap-3 bg-white text-[#0E1523] font-semibold py-3 px-4 rounded-xl hover:bg-white/90 transition-colors text-sm cursor-pointer"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden>
          <path
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            fill="#4285F4"
          />
          <path
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            fill="#34A853"
          />
          <path
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
            fill="#FBBC05"
          />
          <path
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            fill="#EA4335"
          />
        </svg>
        Continue with Google
      </button>
      <EmailAuthForm redirectTo={redirectTo} onSuccess={onSuccess} />
      <LegalConsentNote />
    </div>
  );
}
