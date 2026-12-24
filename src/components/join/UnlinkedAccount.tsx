"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import ClaimFinder from "./ClaimFinder";
import { AlreadyMember, ApplicationInReview, ClaimPending } from "./JoinStatus";
import { useMembershipStatus } from "./useMembershipStatus";

/**
 * The dashboard for a signed-in account with no player linked: where it stands (claim or
 * application in review), or find and claim your profile, or apply as new.
 */
export default function UnlinkedAccount({ user }: { user: User }) {
  const router = useRouter();
  const { status, loading, reload } = useMembershipStatus(user);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#00C8DC] border-t-transparent" />
      </div>
    );
  }

  let body;
  if (status?.player) body = <AlreadyMember nickname={status.player.nickname} />;
  else if (status?.application)
    body = (
      <ApplicationInReview
        nickname={status.application.nickname}
        invited={status.application.invited}
        rated={status.application.rated}
      />
    );
  else if (status?.claim?.status === "pending") body = <ClaimPending nickname={status.claim.nickname} />;
  else
    body = (
      <div className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-black italic uppercase tracking-tighter text-white">Find your profile</h1>
          <p className="text-sm leading-relaxed text-[#B8C4D9]">
            This account isn&apos;t linked to a player yet. If you&apos;ve played a league match, the organizers already
            made your profile: find your name and claim it.
          </p>
        </div>
        <ClaimFinder
          user={user}
          rejected={status?.claim?.status === "rejected"}
          onClaimed={() => void reload()}
          onNotFound={() => router.push("/join?path=new")}
        />
        <p className="text-center text-sm text-[#8A9BB8]">
          Never played in the league?{" "}
          <Link href="/join?path=new" className="font-semibold text-[#00C8DC] hover:underline">
            Apply to join
          </Link>
        </p>
      </div>
    );

  return <div className="mx-auto w-full max-w-lg px-4 py-6">{body}</div>;
}
