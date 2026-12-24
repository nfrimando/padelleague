"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import SignInOptions from "@/components/SignInOptions";
import {
  firstName,
  missingForApplication,
  shortName,
  ASKED_REFERRERS,
  DEFAULT_COUNTRY_CODE,
} from "@/lib/membership/apply";
import { hitLabel, searchLeaguePlayers, type LeaguePlayerHit } from "@/lib/membership/search";
import MemberPicker, { type PickedMember } from "./MemberPicker";
import PhoneField from "./PhoneField";
import PhotoField from "./PhotoField";
import { authHeader } from "./useMembershipStatus";
import { CARD, HINT, INPUT, LABEL, PRIMARY_BTN, TAG_OPTIONAL, TAG_REQUIRED } from "./ui";

export type ApplyMode = "self" | "friend";

type Me = { player_id: number; nickname: string | null; name: string | null } | null;

function Section({
  n,
  title,
  optional = false,
  intro,
  children,
}: {
  n: number;
  title: string;
  optional?: boolean;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`${CARD} space-y-4`}>
      <header className="space-y-1">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-black text-white">
            {n}
          </span>
          <h2 className="text-base font-bold text-white">{title}</h2>
          <span className={optional ? TAG_OPTIONAL : TAG_REQUIRED}>{optional ? "Optional" : "Required"}</span>
        </div>
        {intro && <div className="text-sm leading-relaxed text-[#8A9BB8]">{intro}</div>}
      </header>
      {children}
    </section>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  type = "text",
  autoComplete,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  type?: string;
  autoComplete?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={INPUT}
      />
      {hint && <p className={HINT}>{hint}</p>}
    </div>
  );
}

/**
 * Unclaimed profiles that look like the person being entered: same "First L." as the typed
 * full name, or the same nickname. Debounced.
 */
function useDuplicateGuard(name: string, nickname: string) {
  const [hits, setHits] = useState<{ key: string; hits: LeaguePlayerHit[] }>({ key: "", hits: [] });
  const typedShort = shortName(name).toLowerCase();
  const first = firstName(name);
  const nick = nickname.trim();
  const twoWords = name.trim().split(/\s+/).length >= 2;
  const key = `${twoWords ? typedShort : ""}|${nick.toLowerCase()}`;

  useEffect(() => {
    if (key === "|") return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const [byFirst, byNick] = await Promise.all([
        twoWords ? searchLeaguePlayers(first) : Promise.resolve([]),
        nick.length >= 3 ? searchLeaguePlayers(nick) : Promise.resolve([]),
      ]);
      const seen = new Set<number>();
      const found = [
        ...byFirst.filter((h) => h.short_name.toLowerCase() === typedShort),
        ...byNick.filter((h) => h.nickname.toLowerCase() === nick.toLowerCase()),
      ].filter((h) => h.claimable && !seen.has(h.player_id) && seen.add(h.player_id));
      if (!cancelled) setHits({ key, hits: found });
    }, 500);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [key, first, nick, twoWords, typedShort]);

  return hits.key === key ? hits.hits : [];
}

/**
 * The new-member application: the minimum (name, nickname, WhatsApp number, 3 members played
 * with) in numbered sections, optional extras folded below, and a submit bar that says what's
 * still missing. `mode="friend"` applies on someone else's behalf.
 */
export default function ApplyForm({
  mode,
  user,
  me,
  onSubmitted,
  onClaimInstead,
  onAlreadyKnown,
}: {
  mode: ApplyMode;
  user: User | null;
  /** The signed-in user's own player row, if they're a member. */
  me: Me;
  onSubmitted: (result: { nickname: string; raters: PickedMember[] }) => void;
  onClaimInstead: () => void;
  /** The server says this account is already a member or already applied. */
  onAlreadyKnown: () => void;
}) {
  const friend = mode === "friend";
  const authName = ((user?.user_metadata?.full_name as string | undefined) ?? "").trim();

  const [name, setName] = useState(friend ? "" : authName);
  const [nickname, setNickname] = useState(friend ? "" : firstName(authName));
  const [nicknameEdited, setNicknameEdited] = useState(false);
  const [phone, setPhone] = useState("");
  const [countryCode, setCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [email, setEmail] = useState("");
  const [senderName, setSenderName] = useState(friend ? authName : "");
  const [picked, setPicked] = useState<PickedMember[]>(
    friend && me ? [{ player_id: me.player_id, nickname: me.nickname ?? firstName(me.name), short_name: shortName(me.name) }] : [],
  );
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [dismissedDupes, setDismissedDupes] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dupes = useDuplicateGuard(name, nickname).filter((h) => !dismissedDupes.includes(h.player_id));

  const showEmail = friend || !user;
  const missing = missingForApplication({
    name,
    nickname,
    phone,
    countryCode,
    referrerIds: picked.map((p) => p.player_id),
    email: showEmail ? email : null,
    forSomeoneElse: friend,
    submittedByName: senderName,
    submitterIsMember: Boolean(me) || Boolean(user && authName),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (missing.length > 0 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/membership/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeader()) },
        body: JSON.stringify({
          name,
          nickname,
          phone,
          country_code: countryCode,
          referrer_ids: picked.map((p) => p.player_id),
          email: showEmail ? email : undefined,
          for_someone_else: friend,
          submitted_by_name: friend ? senderName : undefined,
          ...(imageUrl ? { applicant_image_url: imageUrl } : {}),
        }),
      });
      const json = (await res.json()) as { applied?: boolean; error?: string; code?: string };
      if (res.status === 409 && (json.code === "already_applied" || json.code === "already_member")) {
        onAlreadyKnown();
        return;
      }
      if (!res.ok || !json.applied) {
        setError(json.error ?? "The application didn't go through. Try again.");
        return;
      }
      onSubmitted({ nickname: nickname.trim(), raters: picked });
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const you = friend ? "they" : "you";
  const your = friend ? "their" : "your";

  return (
    <form onSubmit={submit} className="space-y-4 pb-28 sm:pb-0" noValidate>
      {!user && !friend && (
        <div className="rounded-2xl border border-[#00C8DC]/25 bg-[#00C8DC]/[0.06] p-5 sm:p-6">
          <p className="text-sm font-bold text-white">Recommended: sign in first</p>
          <p className="mb-4 mt-1 text-sm leading-relaxed text-[#8A9BB8]">
            Once you&apos;re approved, you can sign up for events straight away. No account? Fill in the form
            below.
          </p>
          <SignInOptions redirectTo="/join?path=new" />
        </div>
      )}

      <Section
        n={1}
        title={friend ? "About them" : "About you"}
        intro={friend ? "The person who wants to join." : undefined}
      >
        <TextField
          label="Full name"
          value={name}
          onChange={(v) => {
            setName(v);
            if (!nicknameEdited) setNickname(firstName(v));
          }}
          placeholder="e.g. Lance Gulfo"
          autoComplete={friend ? "off" : "name"}
        />
        <TextField
          label="Nickname"
          value={nickname}
          onChange={(v) => {
            setNickname(v);
            setNicknameEdited(true);
          }}
          placeholder="e.g. Qoqo"
          hint={`What people call ${friend ? "them" : "you"} on court. It's shown publicly instead of ${your} full name.`}
          autoComplete="off"
        />
        <PhoneField
          label={friend ? "Their phone (WhatsApp)" : "Your phone (WhatsApp)"}
          hint={
            friend
              ? "The league messages new members on WhatsApp, so use the number they have WhatsApp on."
              : undefined
          }
          phone={phone}
          countryCode={countryCode}
          onChange={(v) => {
            setPhone(v.phone);
            setCountryCode(v.countryCode);
          }}
        />
      </Section>

      {dupes.length > 0 && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.07] p-5" role="status">
          <p className="font-bold text-amber-200">
            {friend ? "They may already be in the league" : "You may already be in the league"}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-amber-100/70">
            {friend
              ? "If they've played a league match before, the organizers already made their profile. They don't need to apply: they sign in and claim it."
              : "If you've played a league match before, the organizers already made your profile. You don't need to apply: claim it instead."}
          </p>
          <ul className="mt-3 space-y-2">
            {dupes.map((d) => (
              <li
                key={d.player_id}
                className="flex flex-col gap-2 rounded-xl bg-black/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="font-semibold text-white">{hitLabel(d)}</span>
                <span className="flex gap-2">
                  {!friend && (
                    <button
                      type="button"
                      onClick={onClaimInstead}
                      className="rounded-lg bg-amber-300 px-3 py-2 text-sm font-bold text-[#0E1523] transition-colors hover:bg-amber-200 cursor-pointer"
                    >
                      That&apos;s me, claim it
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDismissedDupes((ids) => [...ids, d.player_id])}
                    className="rounded-lg border border-amber-200/30 px-3 py-2 text-sm font-semibold text-amber-100 transition-colors hover:border-amber-200/60 cursor-pointer"
                  >
                    {friend ? "Not them" : "Not me"}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Section
        n={2}
        title={friend ? "Who have they played with?" : "Who have you played with?"}
        intro={
          <>
            Pick at least <strong className="text-white">{ASKED_REFERRERS} league members</strong> {you}&apos;ve played padel
            with. They give {your} starting rating, and{" "}
            <strong className="text-white">
              {friend ? "they can't" : "you can't"} be approved until they&apos;ve rated {friend ? "them" : "you"}
            </strong>
            , so pick people {you}&apos;ll actually reach and let them know it&apos;s coming. Search by their real
            name or nickname.
          </>
        }
      >
        <MemberPicker picked={picked} onChange={setPicked} />
      </Section>

      {friend && !me && (
        <Section n={3} title="About you" intro="So the organizers know who sent this.">
          <TextField
            label="Your name"
            value={senderName}
            onChange={setSenderName}
            placeholder="e.g. Bea Santos"
            autoComplete="name"
          />
        </Section>
      )}

      <Section n={friend && !me ? 4 : 3} title="Extras" optional intro="Skip these if you like.">
        {showEmail && (
          <TextField
            label={friend ? "Their email" : "Your email"}
            type="email"
            value={email}
            onChange={setEmail}
            placeholder="name@example.com"
            autoComplete={friend ? "off" : "email"}
            hint={
              friend
                ? "If they sign in with this email later, their profile links up by itself."
                : "If you sign in with this email later, your profile links up by itself."
            }
          />
        )}
        <div>
          <p className={LABEL}>Photo</p>
          <PhotoField
            onChange={setImageUrl}
            hint={friend ? "A face photo helps the members you picked recognise them." : undefined}
          />
        </div>
      </Section>

      {friend && me && (
        <p className="px-1 text-xs text-[#8A9BB8]">Sent by {me.nickname ?? me.name}, on their behalf.</p>
      )}

      {error && (
        <p className="rounded-xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-300" role="alert">
          {error}
        </p>
      )}

      {/* Fixed to the bottom on phones, inline on larger screens. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#687FA3]/20 bg-[#0E1523]/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:static sm:z-auto sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        <div className="mx-auto max-w-lg space-y-2">
          <p className={`text-center text-xs ${missing.length ? "text-[#8A9BB8]" : "text-emerald-300"}`} aria-live="polite">
            {missing.length
              ? `Still needed: ${missing.join(", ")}`
              : picked.length < ASKED_REFERRERS
                ? "You can send it now, but add one more member if you can."
                : "All set. Send it when you're ready."}
          </p>
          <button type="submit" disabled={missing.length > 0 || submitting} className={PRIMARY_BTN}>
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#0E1523] border-t-transparent" />
                Sending…
              </>
            ) : friend ? (
              "Send their application"
            ) : (
              "Send my application"
            )}
          </button>
        </div>
      </div>
    </form>
  );
}
