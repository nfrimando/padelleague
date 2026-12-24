/** Shared styles for /join. Inputs are 16px on phones so iOS doesn't zoom on focus. */
export const INPUT =
  "w-full min-w-0 rounded-xl border border-[#687FA3]/25 bg-[#0E1523] px-4 py-3 text-base text-white placeholder:text-[#687FA3]/60 transition-colors focus:border-[#00C8DC]/60 focus:outline-none sm:text-sm";

export const LABEL = "mb-1.5 block text-sm font-semibold text-white";

export const HINT = "mt-1.5 text-xs leading-relaxed text-[#8A9BB8]";

export const CARD = "rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6";

export const PRIMARY_BTN =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#00C8DC] px-5 py-3.5 text-base font-black text-[#0E1523] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";

export const GHOST_BTN =
  "inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#687FA3]/30 px-5 py-3 text-sm font-semibold text-[#B8C4D9] transition-colors hover:border-[#687FA3]/60 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";

export const LINK_BTN =
  "text-sm font-semibold text-[#00C8DC] underline-offset-4 transition-colors hover:text-white hover:underline cursor-pointer";

/** Small "Required" / "Optional" tag next to a section title. */
export const TAG_REQUIRED =
  "rounded-full bg-[#00C8DC]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#00C8DC]";
export const TAG_OPTIONAL =
  "rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8A9BB8]";
