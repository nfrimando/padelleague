import Link from "next/link";
import type { ReactNode } from "react";
import SiteHeader from "@/components/SiteHeader";
import { CONTACT_EMAIL } from "@/lib/siteConfig";

const PAGES = [
  ["/about", "About"],
  ["/privacy", "Privacy Policy"],
  ["/terms", "Terms of Service"],
] as const;

type LegalPageProps = {
  eyebrow: string;
  title: string;
  updated?: string;
  intro?: ReactNode;
  children: ReactNode;
};

// Shared shell for the static About / Privacy / Terms pages: header, a
// readable prose column, and links to the sibling pages.
export default function LegalPage({ eyebrow, title, updated, intro, children }: LegalPageProps) {
  return (
    <div className="min-h-screen bg-[#0E1523] text-white">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <header className="mb-10 space-y-2">
          <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#00C8DC]">{eyebrow}</p>
          <h1 className="text-3xl font-black italic uppercase tracking-tighter sm:text-4xl">{title}</h1>
          {updated && <p className="text-xs text-[#687FA3]">Last updated {updated}</p>}
          {intro && <div className="pt-2 text-sm leading-relaxed text-white/70">{intro}</div>}
        </header>

        <div className="space-y-10">{children}</div>

        <footer className="mt-14 flex flex-col gap-4 border-t border-white/10 pt-6 text-xs text-[#687FA3] sm:flex-row sm:items-center sm:justify-between">
          <nav className="flex flex-wrap gap-x-6 gap-y-2">
            {PAGES.map(([href, label]) => (
              <Link key={href} href={href} className="hover:text-white transition-colors">
                {label}
              </Link>
            ))}
          </nav>
          <a href={`mailto:${CONTACT_EMAIL}`} className="hover:text-white transition-colors break-all">
            {CONTACT_EMAIL}
          </a>
        </footer>
      </main>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-black uppercase tracking-tight text-white">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-white/70 [&_a]:text-[#00C8DC] [&_a:hover]:underline [&_strong]:text-white [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

export function ContactLink() {
  return <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;
}

// One-line consent note shown under sign-in buttons.
export function LegalConsentNote({ className = "" }: { className?: string }) {
  return (
    <p className={`text-center text-[11px] leading-relaxed text-white/40 ${className}`}>
      By continuing you agree to our{" "}
      <Link href="/terms" className="text-white/60 underline-offset-2 hover:underline">
        Terms
      </Link>{" "}
      and{" "}
      <Link href="/privacy" className="text-white/60 underline-offset-2 hover:underline">
        Privacy Policy
      </Link>
      .
    </p>
  );
}
