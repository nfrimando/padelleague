"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Mail, Pencil } from "lucide-react";
import { Modal } from "@/components/Modal";
import EditClubForm from "@/components/courts/EditClubForm";
import { CourtsSignIn } from "@/components/courts/community";
import { EmailInstead } from "@/components/courts/wikiForm";
import type { Venue } from "@/lib/courts/types";
import { contributorFull, contributorTooltip } from "@/lib/courts/explore";
import { mailtoChange } from "@/lib/courts/wiki";
import { SITE_URL } from "@/lib/siteConfig";
import { useAuthUser } from "@/lib/useAuthUser";

/**
 * The club page is a wiki: anyone signed in edits it live. Once an admin verifies the club it's
 * locked, and changes go by email.
 */
export default function VenueImprove({ venue }: { venue: Venue }) {
  const [open, setOpen] = useState(false);
  const { user } = useAuthUser();
  const verified = !!venue.verified_at;
  // #suggest opens the editor: on arrival (the map card's "Edit" / "Add its location") and from
  // the hero's "Edit this club" button.
  useEffect(() => {
    if (verified) return;
    const check = () => {
      if (window.location.hash === "#suggest") setOpen(true);
    };
    const t = window.setTimeout(check, 0);
    window.addEventListener("hashchange", check);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("hashchange", check);
    };
  }, [verified]);

  // Drop the hash on close, so the hero button opens it again.
  const close = () => {
    setOpen(false);
    if (window.location.hash === "#suggest") {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
  };

  if (verified) {
    return (
      <section id="suggest" className="scroll-mt-20 rounded-2xl border border-[#00C8DC]/20 bg-[#00C8DC]/[0.04] p-4 sm:p-5">
        <h2 className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-[#7FE7F2]">
          <BadgeCheck className="h-4 w-4" aria-hidden="true" /> Verified club
        </h2>
        <p className="mt-1.5 text-sm text-[#8A9BBA]">
          The league checked this page, so it&apos;s locked to keep it accurate. Spotted something that changed? Email us and we&apos;ll update it.
        </p>
        <a
          href={mailtoChange(venue, SITE_URL)}
          title="Opens your email app with the club filled in"
          className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#22304a] px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-white transition-colors hover:border-[#00C8DC]/50 hover:text-[#00C8DC]"
        >
          <Mail className="h-3.5 w-3.5" aria-hidden="true" /> Email a change
        </a>
        <p className="mt-2 text-[11px] text-[#687FA3]">Photos are still welcome: add them above.</p>
      </section>
    );
  }

  return (
    <section id="suggest" className="scroll-mt-20 rounded-2xl border border-[#00C8DC]/30 bg-[#00C8DC]/[0.05] p-4 sm:p-5">
      <h2 className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.2em] text-[#7FE7F2]">
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Unverified: you can edit it
      </h2>
      <p className="mt-1.5 text-sm text-[#C8D3E6]">
        Know this club? Fix its location, courts, opening date or a closure. Anyone signed in can edit, and changes show at once.
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00C8DC] px-4 py-2.5 text-xs font-black uppercase tracking-[0.15em] text-[#0E1523] transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:w-auto"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit this club
      </button>
      <p className="mt-2 text-[11px] text-[#8A9BBA]" title={contributorTooltip(venue.contributors) ?? undefined}>
        {contributorFull(venue.contributors) ?? "Nobody from the community has edited this club yet. Be the first."}
      </p>
      <Modal isOpen={open} onClose={close} title={`Edit ${venue.name}`} maxWidth="lg">
        {open &&
          (user ? (
            <EditClubForm venue={venue} onDone={close} />
          ) : (
            <>
              <CourtsSignIn redirectTo={`/courts/${venue.venue_id}#suggest`} reason="Sign in to edit this club: your changes show right away." />
              <EmailInstead subject={`Change to ${venue.name}`} />
            </>
          ))}
      </Modal>
    </section>
  );
}
