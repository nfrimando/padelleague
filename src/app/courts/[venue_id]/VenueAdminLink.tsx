"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { checkIsAdmin } from "@/lib/adminCheck";
import { useAuthUser } from "@/lib/useAuthUser";

/** "Edit" shortcut into Admin › Courts, shown to admins only. */
export default function VenueAdminLink({ venueId }: { venueId: string }) {
  const { user } = useAuthUser();
  const [isAdmin, setIsAdmin] = useState(false);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    checkIsAdmin(supabase, userId)
      .then((ok) => active && setIsAdmin(ok))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [userId]);

  if (!userId || !isAdmin) return null;
  return (
    <Link
      href={`/admin?tab=COURTS&venue=${venueId}`}
      className="inline-flex items-center gap-1 rounded-full border border-[#687FA3]/30 bg-[#0E1523]/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#C8D3E6] transition-colors hover:border-[#00C8DC]/50 hover:text-[#00C8DC]"
    >
      <Settings2 className="h-2.5 w-2.5" aria-hidden="true" /> Edit
    </Link>
  );
}
