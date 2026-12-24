"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import EventSignupCta, {
  EventSignupStickyBar,
  resolveSignupState,
} from "@/components/EventSignupCta";
import EventSignupConfirmModal from "@/components/EventSignupConfirmModal";
import EventPairSignupModal from "@/components/EventPairSignupModal";
import type { Event, Player } from "@/lib/types";
import { eventName } from "../eventDisplay";
import type { useEventSignups } from "./useEventSignups";

/**
 * The signup card (with payment), its mobile sticky bar and the confirm and
 * partner-picker modals. Shown while signups are open or the viewer has a
 * signup or invite for this event.
 */
export default function EventSignupSection({
  event,
  signups,
  player,
  isLinked,
}: {
  event: Event;
  signups: ReturnType<typeof useEventSignups>;
  player: Player | null;
  isLinked: boolean;
}) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [showPartnerPicker, setShowPartnerPicker] = useState(false);
  // Back from PayMongo (`?payment=success`): show a banner once and clean the
  // URL. This section only renders after the event loads on the client, so
  // reading `window` here is safe.
  const [paymentJustCompleted, setPaymentJustCompleted] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("payment") === "success",
  );
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("payment") === "success") {
      window.history.replaceState(null, "", `/events/${event.event_id}`);
    }
  }, [event.event_id]);

  const { data } = signups;
  const signupMode = data?.signupMode ?? event.signup_mode ?? "individual";
  const isPaired = signupMode === "paired";
  const viewerSignup = data?.viewerSignup ?? null;
  const incomingInvite = data?.viewerIncomingInvite ?? null;
  const isSignedIn = Boolean(player) || isLinked;
  const isVerified = isLinked && Boolean(player?.is_profile_complete);

  const state = resolveSignupState({
    event,
    signupMode,
    viewerSignup,
    viewerIncomingInvite: incomingInvite,
    isSignedIn,
    isLinked,
    isVerified,
  });

  // The partner picker can't offer the viewer or anyone already accepted.
  const excludedPartnerIds = useMemo(() => {
    const ids = new Set<number>();
    if (player?.player_id != null) ids.add(Number(player.player_id));
    for (const row of data?.roster ?? []) {
      if (row.player_id != null) ids.add(Number(row.player_id));
    }
    return [...ids];
  }, [player, data?.roster]);

  const openPartnerPicker = () => {
    signups.clearError();
    setShowPartnerPicker(true);
  };

  const signUpSolo = async () => {
    if (!isPaired) {
      setShowConfirm(true);
      return;
    }
    if (await signups.signUp({ lookingForPartner: true })) setShowPartnerPicker(false);
  };

  const scrollToCard = () =>
    document
      .getElementById("event-signup-cta")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });

  return (
    <>
      {paymentJustCompleted && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3">
          <div>
            <p className="text-sm font-bold text-emerald-300">Payment received</p>
            <p className="mt-0.5 text-xs text-emerald-300/80">Your registration is being confirmed.</p>
          </div>
          <button
            type="button"
            onClick={() => setPaymentJustCompleted(false)}
            className="shrink-0 text-emerald-300/60 transition-colors hover:text-emerald-200"
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div id="event-signup-cta">
        <EventSignupCta
          event={event}
          signupMode={signupMode}
          viewerSignup={viewerSignup}
          viewerIncomingInvite={incomingInvite}
          partnerStatus={data?.partnerStatus ?? null}
          isSignedIn={isSignedIn}
          isLinked={isLinked}
          isVerified={isVerified}
          loading={signups.loading}
          busy={signups.busy}
          error={signups.error}
          onSignupSolo={() => void signUpSolo()}
          onOpenPartnerPicker={openPartnerPicker}
          onAcceptInvite={signups.acceptInvite}
          onDeclineInvite={signups.declineInvite}
          onCancelPair={signups.cancelPair}
          onWithdraw={signups.withdraw}
        />
      </div>

      {showConfirm && (
        <EventSignupConfirmModal
          eventName={eventName(event)}
          loading={signups.busy}
          error={signups.error}
          onConfirm={() =>
            void signups.signUp().then((ok) => {
              if (ok) setShowConfirm(false);
            })
          }
          onCancel={() => setShowConfirm(false)}
        />
      )}

      {showPartnerPicker && (
        <EventPairSignupModal
          eventName={eventName(event)}
          registrationFee={event.registration_fee}
          requiresPayment={event.requires_payment}
          restrictions={event.restrictions}
          viewerRating={player?.latest_rating ?? null}
          excludePlayerIds={excludedPartnerIds}
          alreadySignedUp={Boolean(viewerSignup && viewerSignup.status !== "cancelled")}
          loading={signups.busy}
          error={signups.error}
          onConfirmPartner={(id) =>
            void signups.signUp({ partnerPlayerId: id }).then((ok) => {
              if (ok) setShowPartnerPicker(false);
            })
          }
          onConfirmSolo={() => void signUpSolo()}
          onCancel={() => {
            setShowPartnerPicker(false);
            signups.clearError();
          }}
        />
      )}

      <EventSignupStickyBar
        state={state}
        signupMode={signupMode}
        incomingInvitePairId={incomingInvite?.pair_id ?? null}
        busy={signups.busy}
        onSignupSolo={() => void signUpSolo()}
        onOpenPartnerPicker={openPartnerPicker}
        onAcceptInvite={signups.acceptInvite}
        onScrollToCard={scrollToCard}
      />
    </>
  );
}
