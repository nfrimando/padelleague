"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Zap } from "lucide-react";
import { ReactNode, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuthUser } from "@/lib/useAuthUser";
import EmailAuthForm from "@/components/EmailAuthForm";

// Primary navigation. Other pages (ladder, predict, tools) remain reachable by
// URL / dashboard but are intentionally not in the nav — see docs/REVAMP.md.
const NAV_LINKS = [
  ["/players", "Players"],
  ["/matches", "Matches"],
  ["/events", "Events"],
  ["/courts", "Courts"],
] as const;

type SiteHeaderProps = {
  activePath?: string;
  rightSlot?: ReactNode;
};

// Inline Google + email sign-in trigger, anchored to `currentPath` so the
// visitor lands back on whatever page they were on. Mounted independently in
// the desktop and mobile nav slots (mutually exclusive via breakpoint classes),
// each with its own open/closed state.
function SignInDropdown({
  currentPath,
  triggerClassName,
  panelClassName,
}: {
  currentPath: string;
  triggerClassName: string;
  panelClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const handleGoogleSignIn = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}${currentPath}`,
        queryParams: { prompt: "select_account" },
      },
    });
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button type="button" onClick={() => setOpen((v) => !v)} className={triggerClassName}>
        Sign In
      </button>
      {open && (
        <div className={panelClassName}>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="w-full flex items-center justify-center gap-3 bg-white text-[#0E1523] font-semibold py-2.5 px-4 rounded-xl hover:bg-white/90 transition-colors text-sm"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            Continue with Google
          </button>
          <EmailAuthForm redirectTo={currentPath} onSuccess={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

export default function SiteHeader({ activePath, rightSlot }: SiteHeaderProps) {
  const pathname = usePathname();
  const currentPath = activePath ?? pathname;
  // Local session check (no network) so the nav pill settles within a frame.
  const { user, isLoading: loading } = useAuthUser();
  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;

  // A section's detail pages (/courts/x) keep its tab active.
  const isActive = (href: string) => currentPath === href || currentPath.startsWith(`${href}/`);

  // Every link carries the same 2px underline (transparent unless active) so
  // switching tabs never moves the row.
  const desktopLinkClass = (href: string) =>
    `border-b-2 pb-1 transition-colors ${
      isActive(href)
        ? "text-white border-[#00C8DC]"
        : "text-[#687FA3] border-transparent hover:text-[#00C8DC]"
    }`;
  const dashboardLinkClass =
    "inline-flex items-center gap-2 rounded-full border border-[#00C8DC]/30 bg-[#00C8DC]/10 px-3 py-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#00C8DC] transition-all hover:border-[#00C8DC]/50 hover:bg-[#00C8DC]/20 hover:text-white";

  // Layout: logo | links | account. On desktop it is a 3-column grid with
  // equal side columns, so the links stay centred whatever the account slot
  // shows (placeholder, Sign In or My Dashboard). On mobile the links sit
  // right after the logo and the account slot is on the far right, so its
  // width can't push them either. Links use <Link> (client navigation), so
  // the cached auth state survives and the account slot doesn't flash.
  return (
    <nav className="sticky top-0 z-50 bg-[#0E1523]/95 backdrop-blur-xl border-b border-[#162032] py-3">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-4 md:grid md:grid-cols-[1fr_auto_1fr]">
        <Link href="/" className="flex items-center gap-3 flex-shrink-0 md:justify-self-start">
          <div className="bg-[#00C8DC] p-1.5 rounded-md shadow-[0_0_15px_rgba(0,200,220,0.4)]">
            <div className="border border-[#0E1523] p-0.5 rounded-sm">
              <Zap className="text-[#0E1523] w-5 h-5" fill="currentColor" />
            </div>
          </div>
          <div className="hidden sm:flex flex-col leading-none">
            <span className="font-black text-xl tracking-tighter uppercase italic text-white">
              PADEL LEAGUE
            </span>
            <span className="font-bold text-[#687FA3] text-[9px] tracking-[0.4em] uppercase">
              PHILIPPINES
            </span>
          </div>
        </Link>

        {/* Desktop links */}
        <div className="hidden md:flex justify-self-center items-center gap-8 pt-1 font-bold text-[11px] uppercase tracking-[0.2em] whitespace-nowrap">
          {NAV_LINKS.map(([href, label]) => (
            <Link key={href} href={href} className={desktopLinkClass(href)}>
              {label}
            </Link>
          ))}
        </div>

        {/* Mobile links */}
        <div className="md:hidden flex-1 min-w-0 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
          <div className="flex gap-5 font-bold text-[11px] uppercase tracking-[0.12em] w-max">
            {NAV_LINKS.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className={
                  isActive(href)
                    ? "text-[#00C8DC]"
                    : "text-white/75 hover:text-[#00C8DC] transition-colors"
                }
              >
                {label}
              </Link>
            ))}
          </div>
        </div>

        {/* Account (fixed height so the bar never changes height) */}
        <div className="flex h-9 flex-shrink-0 items-center justify-end gap-4 md:justify-self-end">
          <div className="hidden md:flex items-center gap-4">
            {loading ? (
              <div className="h-8 w-28 rounded-full bg-[#22304a] animate-pulse" />
            ) : user ? (
              <Link href="/dashboard" className={dashboardLinkClass}>
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt="Profile"
                    referrerPolicy="no-referrer"
                    className="h-5 w-5 rounded-full border border-white/20 object-cover"
                  />
                ) : (
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/20 bg-[#0E1523]/40 text-[9px] font-black text-white">
                    {user.email?.charAt(0).toUpperCase() ?? "M"}
                  </span>
                )}
                My Dashboard
              </Link>
            ) : (
              !rightSlot && (
                <SignInDropdown
                  currentPath={currentPath}
                  triggerClassName="bg-[#00C8DC] text-[#0E1523] px-4 py-2 rounded-full hover:bg-white transition-all text-sm font-bold"
                  panelClassName="absolute right-0 top-full mt-2 w-72 bg-[#0E1523] border border-[#162032] rounded-2xl shadow-2xl p-4 z-50"
                />
              )
            )}
            {rightSlot}
          </div>

          <div className="flex md:hidden items-center gap-2 font-bold text-[11px] uppercase tracking-[0.12em]">
            {rightSlot ?? (loading ? (
              <div className="h-6 w-10 rounded-full bg-[#22304a] animate-pulse" />
            ) : user ? (
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1.5 text-[#00C8DC] hover:text-white transition-colors"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt="Profile"
                    referrerPolicy="no-referrer"
                    className="h-4 w-4 rounded-full border border-white/20 object-cover"
                  />
                ) : null}
                Me
              </Link>
            ) : (
              <SignInDropdown
                currentPath={currentPath}
                triggerClassName="text-[#00C8DC] hover:text-white transition-colors"
                panelClassName="absolute right-0 top-full mt-2 w-64 max-w-[calc(100vw-2rem)] bg-[#0E1523] border border-[#162032] rounded-2xl shadow-2xl p-4 z-50"
              />
            ))}
          </div>
        </div>
      </div>
    </nav>
  );
}
