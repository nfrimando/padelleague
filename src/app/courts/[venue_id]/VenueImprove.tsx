"use client";

import { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
import { Modal } from "@/components/Modal";
import SuggestEditForm from "@/components/courts/SuggestEditForm";
import SuggestChangesForm from "@/components/courts/SuggestChangesForm";
import type { Venue } from "@/lib/courts/types";
import { useAuthUser } from "@/lib/useAuthUser";

/**
 * Community corrections. Signed-in users edit the fields directly (an admin approves each
 * change); visitors describe the change in words.
 */
export default function VenueImprove({ venue }: { venue: Venue }) {
  const [open, setOpen] = useState(false);
  const { user } = useAuthUser();
  // /courts/<id>#suggest (from the map card's "Suggest its location") opens the form.
  useEffect(() => {
    if (window.location.hash !== "#suggest") return;
    const t = window.setTimeout(() => setOpen(true), 0);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <section id="suggest" className="scroll-mt-20 rounded-2xl border border-dashed border-[#687FA3]/25 p-4 sm:p-5">
      <h2 className="text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]">Know this club?</h2>
      <p className="mt-1.5 text-sm text-[#8A9BBA]">
        Help keep this page right: location, courts, opening date or a closure.
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#22304a] px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-white transition-colors hover:border-[#00C8DC]/50 hover:text-[#00C8DC]"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {user ? "Suggest changes" : "Suggest an edit"}
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title={user ? "Suggest changes" : "Suggest an edit"} maxWidth="lg">
        {open &&
          (user ? (
            <SuggestChangesForm venue={venue} onDone={() => setOpen(false)} />
          ) : (
            <>
              <SuggestEditForm venueId={venue.venue_id} venueName={venue.name} onDone={() => setOpen(false)} />
              <p className="mt-4 border-t border-[#162032] pt-3 text-xs text-[#687FA3]">
                Sign in (top of the page) to edit the fields directly instead.
              </p>
            </>
          ))}
      </Modal>
    </section>
  );
}
