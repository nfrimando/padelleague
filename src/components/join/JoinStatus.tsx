"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { CheckCircle2, Clock, Hourglass } from "lucide-react";
import { hitLabel } from "@/lib/membership/search";
import type { PickedMember } from "./MemberPicker";
import { GHOST_BTN, PRIMARY_BTN } from "./ui";

function StatusCard({
  icon,
  tone,
  title,
  children,
}: {
  icon: ReactNode;
  tone: "ok" | "wait";
  title: string;
  children: ReactNode;
}) {
  const ring = tone === "ok" ? "border-emerald-400/25 bg-emerald-400/[0.06]" : "border-amber-400/25 bg-amber-400/[0.06]";
  return (
    <div className={`rounded-2xl border p-5 sm:p-6 ${ring} space-y-4`}>
      <div className="flex gap-3">
        <span className={`mt-0.5 shrink-0 ${tone === "ok" ? "text-emerald-300" : "text-amber-300"}`}>{icon}</span>
        <div className="min-w-0 space-y-1.5">
          <p className="text-lg font-bold text-white">{title}</p>
          <div className="space-y-2 text-sm leading-relaxed text-[#B8C4D9]">{children}</div>
        </div>
      </div>
    </div>
  );
}

function FriendLink({ onFriend }: { onFriend?: () => void }) {
  if (!onFriend) return null;
  return (
    <button type="button" onClick={onFriend} className={GHOST_BTN}>
      Apply for a friend instead
    </button>
  );
}

export function AlreadyMember({ nickname, onFriend }: { nickname: string | null; onFriend?: () => void }) {
  return (
    <div className="space-y-3">
      <StatusCard icon={<CheckCircle2 className="h-6 w-6" />} tone="ok" title={`You're in${nickname ? `, ${nickname}` : ""}`}>
        <p>Your account is linked to your league profile. There&apos;s nothing to fill in here.</p>
      </StatusCard>
      <Link href="/dashboard" className={PRIMARY_BTN}>
        Go to my dashboard
      </Link>
      <FriendLink onFriend={onFriend} />
    </div>
  );
}

export function ClaimPending({ nickname, onFriend }: { nickname: string | null; onFriend?: () => void }) {
  return (
    <div className="space-y-3">
      <StatusCard icon={<Clock className="h-6 w-6" />} tone="wait" title="Claim sent">
        <p>
          You asked to link{nickname ? <> the profile <strong className="text-white">{nickname}</strong></> : " a profile"} to
          this account. An organizer checks it, usually within a day or two.
        </p>
        <p>No need to apply as well. Once it&apos;s linked, your dashboard opens with all your matches and stats.</p>
      </StatusCard>
      <Link href="/events" className={GHOST_BTN}>
        See upcoming events
      </Link>
      <FriendLink onFriend={onFriend} />
    </div>
  );
}

/**
 * The applicant's job: their account waits on their raters, so they chase them (the organizers
 * don't). Members without an account rate through an organizer on WhatsApp.
 */
function NudgeRaters({ friend, names }: { friend: boolean; names?: string }) {
  const who = names ? <strong className="text-white">{names}</strong> : "the members you picked";
  return (
    <div className="rounded-2xl border border-amber-300/25 bg-amber-300/[0.06] p-5 text-sm leading-relaxed text-amber-100/80">
      <p className="font-bold text-amber-200">
        {friend ? "Next: they need to nudge their raters" : "Next: nudge your raters"}
      </p>
      <p className="mt-1">
        {friend ? "Their" : "Your"} account isn&apos;t created until {who} {friend ? "give them" : "give you"} an
        initial rating. The organizers don&apos;t chase them, so {friend ? "they (or you)" : "you"} should message
        them now and ask them to rate. Members who haven&apos;t signed in to the site can just reply to the
        organizer on WhatsApp.
      </p>
    </div>
  );
}

export function ApplicationInReview({
  nickname,
  invited,
  rated,
  onFriend,
}: {
  nickname: string | null;
  invited: number;
  rated: number;
  onFriend?: () => void;
}) {
  return (
    <div className="space-y-3">
      <StatusCard icon={<Hourglass className="h-6 w-6" />} tone="wait" title="Your application is in review">
        <p>
          Thanks{nickname ? `, ${nickname}` : ""}. The members you picked are rating your level
          {invited > 0 && (
            <>
              : <strong className="text-white">{rated} of {invited}</strong> have rated so far
            </>
          )}
          .
        </p>
        <p>Once there are enough ratings, an organizer approves you and messages you on WhatsApp. No need to apply again.</p>
      </StatusCard>
      <NudgeRaters friend={false} />
      <Link href="/events" className={GHOST_BTN}>
        See upcoming events
      </Link>
      <FriendLink onFriend={onFriend} />
    </div>
  );
}

export function ApplicationSent({
  friend,
  nickname,
  raters,
  signedIn,
  onAnother,
}: {
  friend: boolean;
  nickname: string;
  raters: PickedMember[];
  signedIn: boolean;
  onAnother: () => void;
}) {
  const names = raters.map((r) => hitLabel(r).split(" · ")[0]);
  const list =
    names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return (
    <div className="space-y-3">
      <StatusCard icon={<CheckCircle2 className="h-6 w-6" />} tone="ok" title="Application sent">
        <p>
          {friend ? `${nickname}'s application is in.` : `Thanks, ${nickname}.`} We&apos;ve asked{" "}
          <strong className="text-white">{list}</strong> to rate {friend ? "their" : "your"} level.
        </p>
        <p>
          Once they have, an organizer approves {friend ? "them" : "you"} and the league messages{" "}
          {friend ? "them" : "you"} on WhatsApp.
          {!friend && !signedIn && " Sign in later with the email you gave and your profile links up by itself."}
        </p>
      </StatusCard>
      <NudgeRaters friend={friend} names={list} />
      <Link href="/events" className={PRIMARY_BTN}>
        See upcoming events
      </Link>
      {friend && (
        <button type="button" onClick={onAnother} className={GHOST_BTN}>
          Apply for another friend
        </button>
      )}
    </div>
  );
}
