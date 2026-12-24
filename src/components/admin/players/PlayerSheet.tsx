"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, ExternalLink } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { FocusPicker, type Focus } from "../FocusPicker";
import { StepActions, StepNav, StepPanel, nextStep, useStep, type Step } from "../steps";
import { Button, ConfirmButton, Field, Notice, Sheet, adminFetch, errorMessage, inputCls } from "../ui";
import { ContactLinks, phoneOf } from "../contact";

export type AdminPlayer = {
  player_id: number;
  name: string | null;
  nickname: string | null;
  email: string | null;
  image_link: string | null;
  initial_rating: number | null;
  created_at: string | null;
  phone_country_code: string | null;
  phone_number: string | null;
  country: string | null;
  preferred_side: "left" | "right" | "both" | null;
};

type StepKey = "basics" | "whatsapp" | "photo" | "account";

/** Most new players start here; the league median is ~3.2. */
const DEFAULT_RATING = "3.00";
/** Player photos are stored as squares this size. */
const AVATAR_EDGE = 512;

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? "";
}

function ratingBlocker(rating: string): string | null {
  const n = Number(rating);
  return rating.trim() !== "" && Number.isFinite(n) && n >= 0 && n <= 10 ? null : "Enter a starting rating between 0 and 10.";
}

/** New player: a name and a starting rating. The photo comes next, in the player's checklist. */
export function NewPlayerSheet({ onClose, onCreated }: { onClose: () => void; onCreated: (player: AdminPlayer) => void }) {
  const [name, setName] = useState("");
  const [rating, setRating] = useState(DEFAULT_RATING);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blocker = !name.trim() ? "Enter a name." : ratingBlocker(rating);

  const create = async () => {
    if (blocker) return;
    setBusy(true);
    setError(null);
    try {
      const res = await adminFetch<{ player: AdminPlayer }>("/api/admin/players/create", "POST", {
        name: name.trim(),
        nickname: firstName(name),
        imageLink: null,
        initialRating: Number(rating),
      });
      onCreated(res.player);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title="New player"
      subtitle="Just a name and a starting rating. Photo and nickname come next."
      footer={
        <>
          {blocker && name && <span className="mr-auto text-xs text-slate-500">{blocker}</span>}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={busy} disabled={!!blocker} onClick={() => void create()}>Add player</Button>
        </>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      <Field label="Full name" hint={name.trim() ? `Nickname will be “${firstName(name)}”. You can change it next.` : undefined}>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void create()} className={inputCls} />
      </Field>
      <Field label="Starting rating" hint="Most players start around 3. The league median is about 3.2.">
        <input inputMode="decimal" value={rating} onChange={(e) => setRating(e.target.value)} className={`${inputCls} font-mono sm:w-40`} />
      </Field>
    </Sheet>
  );
}

/** One player, one category at a time: Name & rating · WhatsApp · Photo · Account. */
export function PlayerSheet({
  player,
  matches,
  onClose,
  onSaved,
}: {
  player: AdminPlayer;
  matches: number;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const initial = {
    name: player.name ?? "",
    nickname: player.nickname ?? "",
    rating: player.initial_rating != null ? String(player.initial_rating) : "",
  };
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = form.name !== initial.name || form.nickname !== initial.nickname || form.rating !== initial.rating;

  const steps: Step<StepKey>[] = [
    {
      key: "basics",
      label: "Name & rating",
      status: initial.name && initial.nickname && initial.rating ? "done" : "todo",
      note: initial.rating ? `starts at ${Number(initial.rating).toFixed(2)}` : "rating missing",
      dirty,
    },
    {
      key: "whatsapp",
      label: "WhatsApp",
      status: player.phone_number ? "done" : "todo",
      note: phoneOf(player.phone_country_code, player.phone_number) ?? "no number",
    },
    { key: "photo", label: "Photo", status: player.image_link ? "done" : "todo", note: player.image_link ? "set" : "no photo" },
    {
      key: "account",
      label: "Account",
      status: player.email ? "done" : "info",
      note: player.email ? "linked" : "not claimed yet",
    },
  ];
  const [active, setActive] = useStep(steps);
  const next = nextStep(steps, active);
  const go = (k: StepKey) => {
    setActive(k);
    setMsg(null);
  };

  const blocker = !form.name.trim() ? "Enter a name." : !form.nickname.trim() ? "Enter a nickname." : ratingBlocker(form.rating);
  const ratingChanged = form.rating.trim() !== initial.rating;

  const save = async (thenNext: boolean) => {
    if (blocker) return;
    setBusy(true);
    setMsg(null);
    try {
      await adminFetch(`/api/admin/players/${player.player_id}/update`, "PATCH", {
        name: form.name.trim(),
        nickname: form.nickname.trim(),
        imageLink: player.image_link,
        initialRating: Number(form.rating),
      });
      await onSaved(`${form.name.trim()} saved.`);
      setMsg({ ok: true, text: "Saved." });
      if (thenNext && next) go(next.key);
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open onClose={onClose} title={player.name ?? "Player"} subtitle={`Player #${player.player_id}`}>
      <div className="space-y-1 rounded-xl border border-slate-800 bg-slate-900/40 px-3 py-2.5">
        <ContactLinks phone={phoneOf(player.phone_country_code, player.phone_number)} email={player.email} />
        {(player.country || player.preferred_side) && (
          <p className="text-[11px] text-slate-500">
            {[player.country, player.preferred_side && `plays ${player.preferred_side === "both" ? "both sides" : `${player.preferred_side} side`}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </div>

      <StepNav steps={steps} active={active} onSelect={go} />

      {active === "basics" && (
        <StepPanel
          title="Name & rating"
          actions={
            <StepActions
              dirty={dirty}
              busy={busy}
              blocker={blocker}
              message={msg}
              next={next}
              onSave={(n) => void save(n)}
              onDiscard={() => setForm(initial)}
              onNext={() => next && go(next.key)}
            />
          }
        >
          <Field label="Full name" hint="Only members see it.">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Nickname" hint="What visitors see instead of the name.">
            <input value={form.nickname} onChange={(e) => setForm({ ...form, nickname: e.target.value })} className={inputCls} />
          </Field>
          <Field
            label="Starting rating"
            hint={
              matches > 0
                ? `Their current rating comes from ${matches} matches. Changing this only moves the first point of their history.`
                : "No matches yet, so this is also their current rating."
            }
          >
            <input inputMode="decimal" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} className={`${inputCls} font-mono sm:w-40`} />
          </Field>
          {ratingChanged && matches > 0 && <Notice tone="warning">This rewrites the player&apos;s starting point in the rating history.</Notice>}
        </StepPanel>
      )}

      {active === "whatsapp" && (
        <StepPanel
          title="WhatsApp"
          intro="How you reach this player. Only members and admins see it. Players can also change it in Edit profile."
        >
          <PlayerPhone player={player} next={next} onNext={() => next && go(next.key)} onSaved={onSaved} />
        </StepPanel>
      )}

      {active === "photo" && (
        <StepPanel
          title="Photo"
          intro="Shown to members on cards, match results and the profile. Players can also upload their own from their dashboard."
          actions={next ? <Button onClick={() => go(next.key)}>Next: {next.label} →</Button> : undefined}
        >
          <PlayerPhoto player={player} onSaved={onSaved} />
        </StepPanel>
      )}

      {active === "account" && (
        <StepPanel title="Account" intro="Players link their own account; there's nothing to fill in here.">
          <p className="text-sm text-slate-300">
            {player.email ? (
              <>Linked to <span className="text-white">{player.email}</span>.</>
            ) : (
              <>Not linked yet. The player links it by signing in and claiming this profile on /join. You&apos;ll see the claim under Requests.</>
            )}
          </p>
          <Link href={`/players/${player.player_id}`} target="_blank" className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-[#00C8DC]">
            Public profile <ExternalLink className="h-3 w-3" />
          </Link>
        </StepPanel>
      )}
    </Sheet>
  );
}

/** Type a WhatsApp number (PH by default; "+65 …" for abroad), or clear it. */
function PlayerPhone({
  player,
  next,
  onNext,
  onSaved,
}: {
  player: AdminPlayer;
  next: Step<StepKey> | null;
  onNext: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const current = phoneOf(player.phone_country_code, player.phone_number) ?? "";
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = value.trim() !== current;

  const save = async (thenNext: boolean) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await adminFetch<{ player: { phone_country_code: string | null; phone_number: string | null } }>(
        `/api/admin/players/${player.player_id}/phone`,
        "PATCH",
        { phone: value.trim() || null },
      );
      const saved = phoneOf(res.player.phone_country_code, res.player.phone_number);
      setValue(saved ?? "");
      await onSaved(saved ? `${player.name ?? "Player"}'s WhatsApp saved.` : `${player.name ?? "Player"}'s WhatsApp removed.`);
      setMsg({ ok: true, text: "Saved." });
      if (thenNext) onNext();
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Field label="WhatsApp number" hint="0917 123 4567 is saved as +63 9171234567. For a number abroad, start with its code: +65 8123 4567.">
        <input
          type="tel"
          inputMode="tel"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && dirty && void save(false)}
          placeholder="0917 123 4567"
          className={`${inputCls} font-mono sm:w-64`}
        />
      </Field>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 pt-3">
        <StepActions
          dirty={dirty}
          busy={busy}
          blocker={null}
          message={msg}
          next={next}
          onSave={(n) => void save(n)}
          onDiscard={() => setValue(current)}
          onNext={onNext}
        />
      </div>
    </>
  );
}

/** Pick a photo, choose what stays in the circle, upload it as a square. */
function PlayerPhoto({ player, onSaved }: { player: AdminPlayer; onSaved: (message: string) => Promise<void> }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [focus, setFocus] = useState<Focus>({ x: 50, y: 30 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const pick = (f: File | null) => {
    setError(null);
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setError("Choose an image file.");
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
    // Faces are usually in the upper part of a photo.
    setFocus({ x: 50, y: 30 });
  };

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const img = await shrinkPhoto(file, { maxEdge: AVATAR_EDGE, square: true, focus });
      const body = new FormData();
      body.append("file", new File([img.blob], `photo.${img.type === "image/webp" ? "webp" : "jpg"}`, { type: img.type }));
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("You're signed out. Sign in again.");
      const res = await fetch(`/api/admin/players/${player.player_id}/photo`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
        body,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || "Upload failed.");
      setFile(null);
      setPreview(null);
      await onSaved(`${player.name ?? "Player"}'s photo saved.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await adminFetch(`/api/admin/players/${player.player_id}/photo`, "DELETE");
      await onSaved(`${player.name ?? "Player"}'s photo removed.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <Notice tone="error">{error}</Notice>}
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => { pick(e.target.files?.[0] ?? null); e.target.value = ""; }} />

      {preview ? (
        <>
          <FocusPicker
            src={preview}
            value={focus}
            onChange={setFocus}
            previews={[
              { label: "Avatar", aspect: "1 / 1", width: 3, round: true },
              { label: "Profile", aspect: "1 / 1", width: 6, round: true },
            ]}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => { setFile(null); setPreview(null); }} disabled={busy}>Cancel</Button>
            <Button variant="primary" busy={busy} onClick={() => void upload()}>Save photo</Button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-4">
          {player.image_link ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={player.image_link} alt="" className="h-20 w-20 rounded-full border border-slate-700 object-cover" />
          ) : (
            <span className="flex h-20 w-20 items-center justify-center rounded-full border border-dashed border-slate-700 text-slate-500">
              <Camera className="h-6 w-6" />
            </span>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => fileRef.current?.click()}>{player.image_link ? "Replace photo" : "Upload photo"}</Button>
            {player.image_link && <ConfirmButton label="Remove" confirmLabel="Remove photo" busy={busy} onConfirm={() => void remove()} />}
          </div>
        </div>
      )}
    </div>
  );
}
