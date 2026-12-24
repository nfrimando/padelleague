"use client";

import { useRef, useState } from "react";
import { ImagePlus, Star } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { PHOTO_MAX_BYTES, PHOTO_MAX_EDGE, VENUE_PHOTOS_BUCKET, photoFocus, photoUrl } from "@/lib/courts/photos";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { FocusPicker, type Focus, type FocusPreview } from "../FocusPicker";
import { Button, Chip, ConfirmButton, Notice } from "../ui";
import { courtsAdmin, type AdminPhoto } from "./api";

/** Every crop a club cover appears in on the site (sizes measured from the live pages). */
const COVER_PREVIEWS: FocusPreview[] = [
  { label: "Club tile & map card", aspect: "15 / 4", width: 14 },
  { label: "Club page, desktop", aspect: "10 / 3", width: 16 },
  { label: "Club page, phone", aspect: "6 / 5", width: 7 },
  { label: "Gallery", aspect: "1 / 1", width: 5.5 },
];

/**
 * Admin › Courts › a venue › Photos. Upload (published at once; the first becomes the cover),
 * recentre the cover for its crops, pick another cover, approve or delete photos.
 */
export function VenuePhotosStep({
  venueId,
  photos,
  onChanged,
}: {
  venueId: string;
  photos: AdminPhoto[];
  onChanged: () => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const cover = photos.find((p) => p.is_cover) ?? null;
  const others = photos.filter((p) => p !== cover);

  async function upload(files: File[]) {
    setError(null);
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) {
      setError("Choose image files.");
      return;
    }
    try {
      for (let i = 0; i < images.length; i++) {
        setProgress(images.length > 1 ? `Uploading ${i + 1} of ${images.length}…` : "Uploading…");
        const img = await shrinkPhoto(images[i], { maxEdge: PHOTO_MAX_EDGE });
        if (img.blob.size > PHOTO_MAX_BYTES) throw new Error(`${images[i].name} is too large even after resizing.`);
        const start = await courtsAdmin<{ id: number; path: string; token: string }>(`/venues/${venueId}/photos`, "POST", {
          type: img.type,
          width: img.width,
          height: img.height,
        });
        const { error: upError } = await supabase.storage
          .from(VENUE_PHOTOS_BUCKET)
          .uploadToSignedUrl(start.path, start.token, img.blob, { contentType: img.type });
        if (upError) throw new Error("The upload failed. Please try again.");
        await courtsAdmin(`/venues/${venueId}/photos`, "PATCH", { id: start.id });
      }
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setProgress(null);
    }
  }

  const act = async (id: number, body: Record<string, unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await courtsAdmin(`/photos/${id}`, "PATCH", body);
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      {error && <Notice tone="error">{error}</Notice>}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) void upload(files);
        }}
      />
      <button
        type="button"
        disabled={!!progress}
        onClick={() => fileRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void upload(Array.from(e.dataTransfer.files ?? []));
        }}
        className="flex w-full items-center gap-3 rounded-xl border border-dashed border-slate-700 p-4 text-left transition-colors hover:border-[#00C8DC]/50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <ImagePlus className="h-6 w-6 shrink-0 text-[#00C8DC]" />
        <span>
          <span className="block text-sm font-semibold text-white">{progress ?? "Upload photos"}</span>
          <span className="block text-xs text-slate-400">
            Tap to choose or drop files here. They go live at once{cover ? "" : "; the first one becomes the cover"}.
          </span>
        </span>
      </button>

      {cover ? (
        <CoverFocus key={`${cover.id}-${cover.focus_x}-${cover.focus_y}`} cover={cover} busy={busy === cover.id} onSave={(f) => act(cover.id, { action: "focus", ...f })} />
      ) : (
        photos.length > 0 && <Notice tone="warning">No cover yet. Pick one below with the star.</Notice>
      )}

      {others.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
            {cover ? "Other photos" : "Photos"} <span className="text-slate-600">{others.length}</span>
          </h4>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {others.map((p) => (
              <li key={p.id} className="space-y-1.5 rounded-xl border border-slate-800 p-1.5">
                <a href={photoUrl(p.storage_path)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg bg-slate-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photoUrl(p.storage_path)}
                    alt={p.caption ?? ""}
                    loading="lazy"
                    style={{ objectPosition: photoFocus(p.focus_x, p.focus_y) }}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </a>
                <div className="flex flex-wrap items-center gap-1 px-0.5">
                  {p.status === "pending" && <Chip tone="amber">waiting</Chip>}
                  {p.credit_name && <span className="truncate text-[10px] text-slate-500">by {p.credit_name}</span>}
                </div>
                <div className="flex flex-wrap gap-1">
                  <Button className="!px-2 !py-1 text-xs" busy={busy === p.id} onClick={() => void act(p.id, { action: "cover" })}>
                    <Star className="h-3 w-3" /> Cover
                  </Button>
                  {p.status === "pending" && (
                    <Button className="!px-2 !py-1 text-xs" disabled={busy === p.id} onClick={() => void act(p.id, { action: "approve" })}>
                      Approve
                    </Button>
                  )}
                  <ConfirmButton label="Delete" confirmLabel="Delete" disabled={busy === p.id} onConfirm={() => void act(p.id, { action: "reject" })} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function CoverFocus({ cover, busy, onSave }: { cover: AdminPhoto; busy: boolean; onSave: (focus: Focus) => void }) {
  const saved: Focus = { x: cover.focus_x ?? 50, y: cover.focus_y ?? 50 };
  const [focus, setFocus] = useState<Focus>(saved);
  const dirty = focus.x !== saved.x || focus.y !== saved.y;
  const unsupported = cover.focus_x === undefined;

  return (
    <div className="space-y-3 rounded-xl border border-slate-800 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-white">
          <Star className="h-3.5 w-3.5 fill-[#00C8DC] text-[#00C8DC]" /> Cover photo
        </h4>
        <span className="text-[11px] text-slate-500">Shown on the club tile, map card and club page</span>
      </div>
      <FocusPicker src={photoUrl(cover.storage_path)} value={focus} onChange={setFocus} previews={COVER_PREVIEWS} />
      {unsupported && (
        <Notice tone="warning">Recentring needs the photo-focus database update (migration 20261225000004). Until it&apos;s applied, covers stay centred.</Notice>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {dirty && (
          <Button variant="ghost" onClick={() => setFocus(saved)} disabled={busy}>
            Reset
          </Button>
        )}
        <Button variant="primary" busy={busy} disabled={!dirty || unsupported} onClick={() => onSave(focus)}>
          Save focus
        </Button>
      </div>
    </div>
  );
}
