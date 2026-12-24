"use client";

import { useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { Plus } from "lucide-react";
import { useAuthUser } from "@/lib/useAuthUser";
import { useViewerIsMember } from "@/lib/useViewerIsMember";
import { useCurrentPlayer } from "@/lib/useCurrentPlayer";
import { Button, Notice, Sheet } from "@/components/admin/ui";
import { AddMatchSheet } from "./AddMatchSheet";

const STYLES = {
  /** Big accent button for page heroes and toolbars. */
  primary:
    "inline-flex items-center justify-center gap-1.5 rounded-full bg-[#00C8DC] px-4 py-2 text-sm font-bold text-[#0E1523] shadow-[0_0_18px_rgba(0,200,220,0.35)] transition-all hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/50",
  /** Small pill for the dashboard hero's action row. */
  hero: "inline-flex items-center gap-1.5 rounded-full bg-[#00C8DC] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-widest text-[#0E1523] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/50",
  /** Desktop nav pill, next to My Dashboard. */
  nav: "inline-flex items-center gap-1.5 rounded-full bg-[#00C8DC] px-3 py-2 text-[11px] font-bold uppercase tracking-[0.2em] text-[#0E1523] transition-all hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/50",
  /** Compact round button for the mobile nav. */
  icon: "inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#00C8DC] text-[#0E1523] transition-all hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/50",
} as const;

/** Waits for the signed-in player's row, then opens the add-match sheet. */
function AddMatchFlow({ onClose }: { onClose: () => void }) {
  const { player, isLoading } = useCurrentPlayer();
  if (isLoading) return null;
  if (!player) {
    return (
      <Sheet open onClose={onClose} title="Add a match" footer={<Button onClick={onClose}>Close</Button>}>
        <Notice tone="info">Only league members with a linked player profile can add matches.</Notice>
      </Sheet>
    );
  }
  return <AddMatchSheet myPlayerId={String(player.player_id)} onClose={onClose} />;
}

/**
 * "Add match" for signed-in members: opens a sheet to schedule a match or post a played one.
 * Renders nothing for visitors. The sheet is portalled so a sticky, blurred parent can't clip it.
 */
export function AddMatchButton({
  variant = "primary",
  className = "",
}: {
  variant?: keyof typeof STYLES;
  className?: string;
}) {
  const { user } = useAuthUser();
  const isMember = useViewerIsMember();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (!user || !isMember) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Add a match"
        className={`${STYLES[variant]} ${className}`}
      >
        <Plus className={variant === "icon" ? "h-4 w-4" : "h-3.5 w-3.5"} strokeWidth={3} />
        {variant !== "icon" && <span>Add match</span>}
      </button>
      {open && createPortal(<AddMatchFlow onClose={close} />, document.body)}
    </>
  );
}
