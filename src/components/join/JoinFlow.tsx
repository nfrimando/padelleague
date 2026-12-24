"use client";

import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import SignInOptions from "@/components/SignInOptions";
import { useCurrentPlayer } from "@/lib/useCurrentPlayer";
import ApplyForm from "./ApplyForm";
import ClaimFinder from "./ClaimFinder";
import JoinChoice from "./JoinChoice";
import type { PickedMember } from "./MemberPicker";
import { AlreadyMember, ApplicationInReview, ApplicationSent, ClaimPending } from "./JoinStatus";
import { useMembershipStatus } from "./useMembershipStatus";
import { CARD } from "./ui";

type Path = "claim" | "new" | "friend";

function readPath(params: URLSearchParams): Path | null {
  const p = params.get("path");
  if (p === "claim" || p === "new" || p === "friend") return p;
  if (params.get("apply") === "1") return "new"; // old links
  return null;
}

/** Push (not replace) so the phone's back button returns to the previous step. */
function pushPath(path: Path | null) {
  const params = new URLSearchParams(window.location.search);
  params.delete("apply");
  if (path) params.set("path", path);
  else params.delete("path");
  const qs = params.toString();
  window.history.pushState(null, "", qs ? `?${qs}` : window.location.pathname);
  window.scrollTo({ top: 0 });
}

function Header({ title, intro, onBack }: { title: string; intro?: ReactNode; onBack?: () => void }) {
  return (
    <header className="mb-5 space-y-2">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 mb-1 inline-flex items-center gap-1 rounded-lg px-1 py-1 text-sm font-semibold text-[#8A9BB8] transition-colors hover:text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
      )}
      <h1 className="text-3xl font-black italic uppercase tracking-tighter text-white">{title}</h1>
      {intro && <div className="text-sm leading-relaxed text-[#B8C4D9]">{intro}</div>}
    </header>
  );
}

function Spinner() {
  return (
    <div className="flex justify-center py-16">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#00C8DC] border-t-transparent" />
    </div>
  );
}

/**
 * /join: one question first (played before → claim your profile, new → apply, or apply for a
 * friend), then a single focused screen. Signed-in accounts see where they stand instead of a
 * form they've already sent.
 */
export default function JoinFlow() {
  const params = useSearchParams();
  const path = readPath(new URLSearchParams(params.toString()));
  const { user, player, isLoading } = useCurrentPlayer();
  const { status, loading: statusLoading, reload } = useMembershipStatus(user);
  const [sent, setSent] = useState<{ friend: boolean; nickname: string; raters: PickedMember[] } | null>(null);
  const [formKey, setFormKey] = useState(0);

  const go = (p: Path | null) => {
    setSent(null);
    pushPath(p);
  };
  const back = () => go(null);

  let content: ReactNode;
  if (isLoading || statusLoading) {
    content = <Spinner />;
  } else if (sent) {
    content = (
      <>
        <Header title="Done" />
        <ApplicationSent
          friend={sent.friend}
          nickname={sent.nickname}
          raters={sent.raters}
          signedIn={Boolean(user)}
          onAnother={() => {
            setSent(null);
            setFormKey((k) => k + 1);
            window.scrollTo({ top: 0 });
          }}
        />
      </>
    );
  } else if (path === "friend") {
    content = (
      <>
        <Header
          title="Apply for a friend"
          intro="For someone who wants to join but won't fill this in themselves. The league contacts them on WhatsApp."
          onBack={back}
        />
        <ApplyForm
          key={`friend-${formKey}`}
          mode="friend"
          user={user}
          me={player ? { player_id: Number(player.player_id), nickname: player.nickname ?? null, name: player.name ?? null } : null}
          onSubmitted={(r) => {
            setSent({ friend: true, ...r });
            window.scrollTo({ top: 0 });
          }}
          onClaimInstead={() => go("claim")}
          onAlreadyKnown={() => void reload()}
        />
      </>
    );
  } else if (player || status?.player) {
    content = (
      <>
        <Header title="Join the league" />
        <AlreadyMember nickname={player?.nickname ?? status?.player?.nickname ?? null} onFriend={() => go("friend")} />
      </>
    );
  } else if (status?.application) {
    content = (
      <>
        <Header title="Join the league" />
        <ApplicationInReview
          nickname={status.application.nickname}
          invited={status.application.invited}
          rated={status.application.rated}
          onFriend={() => go("friend")}
        />
      </>
    );
  } else if (status?.claim?.status === "pending") {
    content = (
      <>
        <Header title="Claim your profile" />
        <ClaimPending nickname={status.claim.nickname} onFriend={() => go("friend")} />
      </>
    );
  } else if (path === "claim") {
    content = (
      <>
        <Header
          title="Claim your profile"
          intro={
            <>
              <p>
                You&apos;re already in the league: the organizers made your profile when you first played. Claiming
                links it to your account, so you can see your stats and sign up for events yourself.
              </p>
            </>
          }
          onBack={back}
        />
        {user ? (
          <ClaimFinder
            user={user}
            rejected={status?.claim?.status === "rejected"}
            onClaimed={() => void reload()}
            onNotFound={() => go("new")}
          />
        ) : (
          <div className={`${CARD} space-y-4`}>
            <div className="space-y-1">
              <p className="font-bold text-white">Step 1: sign in</p>
              <p className="text-sm leading-relaxed text-[#8A9BB8]">
                Use Google or any email. Next you&apos;ll find your name and tap &ldquo;This is me&rdquo;. An organizer
                links it, usually within a day or two.
              </p>
            </div>
            <SignInOptions redirectTo="/join?path=claim" />
            <p className="border-t border-white/10 pt-4 text-xs leading-relaxed text-[#8A9BB8]">
              Don&apos;t want an account? That&apos;s fine: you can keep playing, since the organizers already have you.
              Claiming only lets you see your stats and sign up for events yourself.
            </p>
          </div>
        )}
      </>
    );
  } else if (path === "new") {
    content = (
      <>
        <Header
          title="Apply to join"
          intro="Three short steps. Members you've played with rate your level, then an organizer approves you."
          onBack={back}
        />
        <ApplyForm
          key={`self-${formKey}`}
          mode="self"
          user={user}
          me={null}
          onSubmitted={(r) => {
            setSent({ friend: false, ...r });
            window.scrollTo({ top: 0 });
          }}
          onClaimInstead={() => go("claim")}
          onAlreadyKnown={() => void reload()}
        />
      </>
    );
  } else {
    content = (
      <>
        <Header
          title="Join the league"
          intro="Padel League PH is a competitive padel league in the Philippines. Every match counts toward your rating."
        />
        <JoinChoice onClaim={() => go("claim")} onNew={() => go("new")} onFriend={() => go("friend")} />
      </>
    );
  }

  return <div className="mx-auto w-full max-w-lg px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-6 sm:pt-10">{content}</div>;
}
