"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { AddMatchButton } from "@/components/matches/AddMatchButton";
import { Zap } from "lucide-react";
import { ReactNode, useEffect, useRef, useState } from "react";
import { useAuthUser } from "@/lib/useAuthUser";
import SignInOptions from "@/components/SignInOptions";

// Primary navigation. Predict and Tools are archived (archive/predict-tools) and
// redirect to /dashboard — see docs/REVAMP.md.
const NAV_LINKS = [
  ["/players", "Players"],
  ["/matches", "Matches"],
  ["/courts", "Courts"],
  ["/events", "Events"],
] as const;

type SiteHeaderProps = {
  activePath?: string;
  rightSlot?: ReactNode;
};

// Google + email sign-in trigger, anchored to `currentPath` so the visitor lands back on
// whatever page they were on. Mounted independently in the desktop and mobile nav slots
// (mutually exclusive via breakpoint classes), each with its own open/closed state.
// `wrapperClassName` decides what the panel is positioned against: the button on desktop,
// the whole bar on phones (so it spans the screen under the nav).
function SignInDropdown({
  currentPath,
  wrapperClassName,
  triggerClassName,
  panelClassName,
}: {
  currentPath: string;
  wrapperClassName: string;
  triggerClassName: string;
  panelClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div className={wrapperClassName} ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={triggerClassName}
      >
        Sign In
      </button>
      {open && (
        <div className={panelClassName} role="dialog" aria-label="Sign in">
          <SignInOptions redirectTo={currentPath} onSuccess={() => setOpen(false)} />
          <p className="mt-4 border-t border-[#162032] pt-3 text-center text-sm normal-case tracking-normal font-normal text-[#8A9BB8]">
            New to the league?{" "}
            <Link
              href="/join"
              onClick={() => setOpen(false)}
              className="font-semibold text-[#00C8DC] hover:text-white hover:underline underline-offset-4"
            >
              Join
            </Link>
          </p>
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-3 sm:gap-4 md:grid md:grid-cols-[1fr_auto_1fr]">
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
          <div className="flex gap-2.5 min-[400px]:gap-4 sm:gap-5 font-bold text-[11px] uppercase tracking-[0.02em] sm:tracking-[0.12em] w-max">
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
              <>
              <AddMatchButton variant="nav" />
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
              </>
            ) : (
              !rightSlot && (
                <SignInDropdown
                  currentPath={currentPath}
                  wrapperClassName="relative"
                  triggerClassName="bg-[#00C8DC] text-[#0E1523] px-4 py-2 rounded-full hover:bg-white transition-all text-sm font-bold"
                  panelClassName="absolute right-0 top-full mt-2 w-80 max-h-[calc(100dvh-6rem)] overflow-y-auto bg-[#0E1523] border border-[#162032] rounded-2xl shadow-2xl p-4 z-50"
                />
              )
            )}
            {rightSlot}
          </div>

          <div className="flex md:hidden items-center gap-2 font-bold text-[11px] uppercase tracking-[0.04em] sm:tracking-[0.12em]">
            {rightSlot ?? (loading ? (
              <div className="h-6 w-10 rounded-full bg-[#22304a] animate-pulse" />
            ) : user ? (
              <>
              <AddMatchButton variant="icon" />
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
              </>
            ) : (
              <SignInDropdown
                currentPath={currentPath}
                wrapperClassName="static"
                triggerClassName="text-[#00C8DC] hover:text-white transition-colors"
                panelClassName="absolute inset-x-3 top-full mt-2 max-h-[calc(100dvh-5rem)] overflow-y-auto text-sm font-normal normal-case tracking-normal bg-[#0E1523] border border-[#162032] rounded-2xl shadow-2xl p-4 z-50"
              />
            ))}
          </div>
        </div>
      </div>
    </nav>
  );
}
