"use client";

import { useEffect, useState } from "react";
import { useNavHeight } from "@/lib/useNavHeight";

export type NavSection = { id: string; label: string; count?: number };

/**
 * Sticky jump links under the site nav. Highlights the section in view
 * (scroll-spy) and scrolls to a section on click.
 */
export default function SectionNav({ sections }: { sections: NavSection[] }) {
  const navHeight = useNavHeight();
  const [active, setActive] = useState(sections[0]?.id ?? "");
  const ids = sections.map((s) => s.id).join(",");

  useEffect(() => {
    const els = ids
      .split(",")
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (els.length === 0) return;
    // A section is "current" once its top passes a line just below the sticky bars.
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: `-${navHeight + 56}px 0px -55% 0px` },
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [ids, navHeight]);

  function jump(id: string) {
    const el = document.getElementById(id);
    if (!el) return;
    setActive(id);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  return (
    <div className="sticky z-30 -mx-0 bg-[#0E1523]/90 py-2 backdrop-blur supports-[backdrop-filter]:bg-[#0E1523]/75" style={{ top: navHeight }}>
      <nav aria-label="Dashboard sections" className="flex gap-1.5 overflow-x-auto px-4 sm:px-0 [scrollbar-width:none]">
        {sections.map((s) => {
          const on = s.id === active;
          return (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                jump(s.id);
              }}
              aria-current={on ? "true" : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-black uppercase tracking-widest transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60 ${
                on
                  ? "border-[#00C8DC]/40 bg-[#00C8DC]/10 text-[#00C8DC]"
                  : "border-[#687FA3]/15 text-[#687FA3] hover:border-[#687FA3]/40 hover:text-white"
              }`}
            >
              {s.label}
              {s.count ? (
                <span className="rounded-full bg-amber-400/90 px-1.5 text-[10px] leading-4 text-[#0E1523] tabular-nums">{s.count}</span>
              ) : null}
            </a>
          );
        })}
      </nav>
    </div>
  );
}
