"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Check } from "lucide-react";
import { supabase } from "@/lib/supabase";
import SiteHeader from "@/components/SiteHeader";
import SignInOptions from "@/components/SignInOptions";
import { INPUT, LABEL, HINT, CARD, PRIMARY_BTN, LINK_BTN } from "@/components/join/ui";

type PageState = "waiting" | "form" | "success" | "invalid";

const MIN_LENGTH = 6;

/**
 * Where Supabase's password-reset email lands (`EmailAuthForm` › "Forgot password?").
 * The link signs the person in with a recovery session; `updateUser` then sets the password,
 * so on success they're already signed in.
 */
export default function ResetPasswordPage() {
  const [pageState, setPageState] = useState<PageState>("waiting");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [askNewLink, setAskNewLink] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setPageState("form");
    });

    // A recovery session may already exist (the link's hash was parsed before we subscribed).
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setPageState("form");
      } else {
        // Give the hash-based sign-in a moment before calling the link dead.
        timer = setTimeout(() => {
          setPageState((prev) => (prev === "waiting" ? "invalid" : prev));
        }, 2000);
      }
    });

    return () => {
      subscription.unsubscribe();
      if (timer) clearTimeout(timer);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }

    setLoading(true);
    setError(null);
    const { error: err } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (err) setError(err.message);
    else setPageState("success");
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0E1523] text-white">
      <SiteHeader />
      <main className="flex flex-1 justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-sm">
          {pageState === "waiting" && (
            <div className="flex justify-center py-16" role="status" aria-label="Checking your link">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#00C8DC] border-t-transparent" />
            </div>
          )}

          {pageState === "invalid" && (
            <div className={`${CARD} space-y-4`}>
              <h1 className="text-xl font-black tracking-tight">This link has expired</h1>
              <p className="text-sm leading-relaxed text-[#B8C4D9]">
                Password reset links work once and only for a short while. Ask for a new one: sign in with
                email and tap <span className="font-semibold text-white">Forgot password?</span>
              </p>
              {askNewLink ? (
                <SignInOptions redirectTo="/dashboard" />
              ) : (
                <button type="button" onClick={() => setAskNewLink(true)} className={PRIMARY_BTN}>
                  Send a new link
                </button>
              )}
              <p className="text-center">
                <Link href="/" className={LINK_BTN}>
                  Back to home
                </Link>
              </p>
            </div>
          )}

          {pageState === "success" && (
            <div className={`${CARD} space-y-4 text-center`}>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
                <Check className="h-6 w-6" aria-hidden />
              </div>
              <h1 className="text-xl font-black tracking-tight">Password updated</h1>
              <p className="text-sm text-[#B8C4D9]">You&apos;re signed in. Use the new password next time.</p>
              <Link href="/dashboard" className={PRIMARY_BTN}>
                Go to my dashboard
              </Link>
            </div>
          )}

          {pageState === "form" && (
            <form onSubmit={handleSubmit} className={`${CARD} space-y-5`} noValidate>
              <div>
                <h1 className="text-xl font-black tracking-tight">Set a new password</h1>
                <p className="mt-1 text-sm text-[#B8C4D9]">Choose a new password for your account.</p>
              </div>

              <div>
                <label htmlFor="new-password" className={LABEL}>
                  New password
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={show ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    autoFocus
                    required
                    minLength={MIN_LENGTH}
                    className={`${INPUT} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? "Hide password" : "Show password"}
                    aria-pressed={show}
                    className="absolute inset-y-0 right-0 flex w-12 cursor-pointer items-center justify-center rounded-r-xl text-[#8A9BB8] transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#00C8DC]"
                  >
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className={HINT}>At least {MIN_LENGTH} characters.</p>
              </div>

              <div>
                <label htmlFor="confirm-password" className={LABEL}>
                  Type it again
                </label>
                <input
                  id="confirm-password"
                  type={show ? "text" : "password"}
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  required
                  className={INPUT}
                />
              </div>

              {error && (
                <p className="text-sm text-red-400" role="alert">
                  {error}
                </p>
              )}

              <button type="submit" disabled={loading} className={PRIMARY_BTN}>
                {loading ? "Saving…" : "Save new password"}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
