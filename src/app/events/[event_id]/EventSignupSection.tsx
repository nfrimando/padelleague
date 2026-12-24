"use client";

import { useMemo, useState } from "react";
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
 * The signup card (with how-to-pay note), its mobile sticky bar and the confirm and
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

  return (
    <>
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
      />
    </>
  );
}
