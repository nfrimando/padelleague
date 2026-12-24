"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, MessageCircle } from "lucide-react";
import PaymentNote from "@/components/PaymentNote";
import {
  signupStatusBadgeClass,
  signupStatusLabel,
  type MySignupDetail,
} from "@/lib/eventSignupStatus";
import { formatDateRange } from "@/app/events/eventDisplay";
import PartnerInvitePrompt from "./PartnerInvitePrompt";
import RatingRequestsPrompt from "./RatingRequestsPrompt";
import type { DashboardTodos } from "./useDashboardTodos";

/** How many items the To do section shows (0 hides it and its nav chip). */
export function todoCount(
  t: Pick<DashboardTodos, "invites" | "signups" | "openEvents" | "ratingRequests">,
  missingWhatsApp = false,
): number {
  return t.invites.length + t.signups.length + t.openEvents.length + t.ratingRequests.length + (missingWhatsApp ? 1 : 0);
}

const approvedUnpaid = (s: MySignupDetail) =>
  (s.status === "accepted" || s.status === "pending_payment") && s.event.requires_payment && !s.paid;

function SignupRow({ signup }: { signup: MySignupDetail }) {
  const needsPartner = signup.event.signup_mode === "paired" && signup.looking_for_partner;
  const label = approvedUnpaid(signup)
    ? "Approved · unpaid"
    : signup.status === "accepted" || signup.status === "pending_payment"
      ? signup.event.requires_payment ? "Approved · paid" : "Approved"
      : signupStatusLabel(signup.status);
  return (
    <li className="rounded-xl border border-[#687FA3]/15 bg-[#0E1523]/60 p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-3">
        <Link href={`/events/${signup.event_id}`} className="min-w-0 group">
          <p className="truncate text-sm font-bold text-white group-hover:text-[#00C8DC] transition-colors">
            {signup.event.name ?? `Event #${signup.event_id}`}
          </p>
          <p className="text-xs text-[#687FA3]">{formatDateRange(signup.event.start_date, signup.event.end_date)}</p>
        </Link>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-widest ${signupStatusBadgeClass(signup.status)}`}>
            {label}
          </span>
          {needsPartner && (
            <Link href={`/events/${signup.event_id}`} className="text-[10px] font-black uppercase tracking-widest text-violet-300 hover:text-violet-200">
              Needs partner
            </Link>
          )}
        </div>
      </div>
      {approvedUnpaid(signup) && (
        <PaymentNote
          registrationFee={signup.event.registration_fee}
          paymentInstructions={signup.event.payment_instructions}
        />
      )}
    </li>
  );
}

type Props = {
  todos: DashboardTodos;
  /** Unverified players can't join events yet. */
  verified: boolean;
  /** No WhatsApp number on file: ask for one (opens Edit profile). */
  onAddWhatsApp?: () => void;
  /** The member's matches awaiting a score or a confirmation (shown first). */
  matchTodos?: ReactNode;
};

/** Things to act on: match scores to post or confirm, a missing WhatsApp, partner invites, rating requests, my event signups, events to join. */
export default function DashboardTodo({ todos, verified, onAddWhatsApp, matchTodos }: Props) {
  const { invites, signups, openEvents, ratingRequests } = todos;
  return (
    <div className="space-y-3">
      {matchTodos}

      {onAddWhatsApp && (
        <div className="flex items-center justify-between gap-3 bg-[#162032] border-y sm:border border-[#687FA3]/10 sm:rounded-3xl px-4 sm:px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#00C8DC]" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">Add your WhatsApp number</p>
              <p className="text-xs text-[#687FA3]">So the organizers can reach you about matches and events. Only members see it.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onAddWhatsApp}
            className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-[#00C8DC] px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-[#0E1523] hover:bg-white transition-colors"
          >
            Add <ChevronRight size={11} />
          </button>
        </div>
      )}

      {invites.map((invite) => (
        <PartnerInvitePrompt
          key={invite.pair_id}
          invite={invite}
          busy={todos.busyInviteId === invite.pair_id}
          onAccept={(i) => void todos.respondToInvite(i, "accept")}
          onDecline={(i) => void todos.respondToInvite(i, "decline")}
        />
      ))}

      <RatingRequestsPrompt requests={ratingRequests} />

      {signups.length > 0 && (
        <div className="bg-[#162032] border-y sm:border border-[#687FA3]/10 sm:rounded-3xl px-4 sm:px-5 py-4">
          <p className="mb-3 text-[10px] font-black uppercase tracking-[0.3em] text-[#687FA3]">My events</p>
          <ul className="space-y-2">
            {signups.map((s) => (
              <SignupRow key={s.id} signup={s} />
            ))}
          </ul>
        </div>
      )}

      {openEvents.length > 0 && (
        <div className="bg-[#00C8DC]/5 border-y sm:border border-[#00C8DC]/20 sm:rounded-3xl px-4 sm:px-5 py-4">
          <p className="mb-3 text-[10px] font-black uppercase tracking-[0.3em] text-[#00C8DC]">Signups open</p>
          <ul className="space-y-2">
            {openEvents.map((e) => (
              <li key={e.event_id} className="flex items-center justify-between gap-3">
                <Link href={`/events/${e.event_id}`} className="min-w-0 group">
                  <p className="truncate text-sm font-bold text-white group-hover:text-[#00C8DC] transition-colors">
                    {e.name ?? `Event #${e.event_id}`}
                  </p>
                  <p className="text-xs text-[#687FA3]">{formatDateRange(e.start_date, e.end_date)}</p>
                </Link>
                {!verified ? (
                  <span className="shrink-0 text-[10px] font-black uppercase tracking-widest text-amber-400/80">Verify first</span>
                ) : e.signup_mode === "paired" ? (
                  // A paired signup needs a partner choice, which lives on the event page.
                  <Link
                    href={`/events/${e.event_id}`}
                    className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-[#00C8DC] px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-[#0E1523] hover:bg-white transition-colors"
                  >
                    Pair up <ChevronRight size={11} />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => void todos.register(e.event_id)}
                    disabled={todos.registering}
                    className="shrink-0 inline-flex items-center gap-0.5 rounded-full bg-[#00C8DC] px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-[#0E1523] hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Join <ChevronRight size={11} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
