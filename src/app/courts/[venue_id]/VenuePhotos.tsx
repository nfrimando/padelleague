"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ChevronLeft, ChevronRight, ImagePlus } from "lucide-react";
import { Modal } from "@/components/Modal";
import { CourtsSignIn, courtsApi } from "@/components/courts/community";
import { supabase } from "@/lib/supabase";
import { PHOTO_LIMITS, type VenuePhoto } from "@/lib/courts/community";
import { PHOTO_MAX_BYTES, PHOTO_MAX_EDGE, VENUE_PHOTOS_BUCKET, photoUrl } from "@/lib/courts/photos";
import { useAuthUser } from "@/lib/useAuthUser";

const sectionTitle = "text-[11px] font-black uppercase tracking-[0.2em] text-[#687FA3]";

/** Approved photos in a grid with a lightbox, and "Add a photo" for signed-in users. */
export default function VenuePhotos({ venueId, venueName, photos }: { venueId: string; venueName: string; photos: VenuePhoto[] }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const { user } = useAuthUser();
  const shown = photos.slice(0, 7);
  const current = viewing != null ? photos[viewing] : null;

  useEffect(() => {
    if (viewing == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setViewing((i) => (i == null ? i : (i + 1) % photos.length));
      if (e.key === "ArrowLeft") setViewing((i) => (i == null ? i : (i - 1 + photos.length) % photos.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewing, photos.length]);

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className={sectionTitle}>Photos{photos.length ? ` (${photos.length})` : ""}</h2>
        <button type="button" onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00C8DC] transition-colors hover:text-white">
          <ImagePlus size={13} /> Add a photo
        </button>
      </div>

      {photos.length === 0 ? (
        <button type="button" onClick={() => setAdding(true)}
          className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#687FA3]/25 p-5 text-left transition-colors hover:border-[#00C8DC]/40">
          <Camera className="h-6 w-6 shrink-0 text-[#687FA3]" />
          <span>
            <span className="block text-sm font-bold text-white">No photos yet</span>
            <span className="block text-xs text-[#8A9BBA]">Got a shot of the courts? Share it so others know what to expect.</span>
          </span>
        </button>
      ) : (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {shown.map((p, i) => (
            <li key={p.id} className={i === 0 ? "col-span-2 row-span-2" : ""}>
              <button type="button" onClick={() => setViewing(i)}
                className="group relative block h-full w-full overflow-hidden rounded-xl bg-[#0E1523] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl(p.storage_path)} alt={p.caption ?? `${venueName} photo`} loading="lazy"
                  className="aspect-square h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                {i === shown.length - 1 && photos.length > shown.length && (
                  <span className="absolute inset-0 flex items-center justify-center bg-[#0E1523]/70 text-sm font-bold text-white">
                    +{photos.length - shown.length}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal isOpen={current != null} onClose={() => setViewing(null)} title={venueName} maxWidth="xl">
        {current && (
          <figure className="space-y-2">
            <div className="relative overflow-hidden rounded-xl bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrl(current.storage_path)} alt={current.caption ?? `${venueName} photo`} className="mx-auto max-h-[70vh] w-auto" />
              {photos.length > 1 && (
                <>
                  <button type="button" aria-label="Previous photo"
                    onClick={() => setViewing((i) => (i == null ? i : (i - 1 + photos.length) % photos.length))}
                    className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80">
                    <ChevronLeft size={18} />
                  </button>
                  <button type="button" aria-label="Next photo"
                    onClick={() => setViewing((i) => (i == null ? i : (i + 1) % photos.length))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80">
                    <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>
            <figcaption className="flex flex-wrap justify-between gap-2 text-xs text-[#8A9BBA]">
              <span>{current.caption}</span>
              <span>{current.credit_name ? `Photo: ${current.credit_name}` : ""} · {(viewing ?? 0) + 1}/{photos.length}</span>
            </figcaption>
          </figure>
        )}
      </Modal>

      <Modal isOpen={adding} onClose={() => setAdding(false)} title="Add a photo" maxWidth="md">
        {adding &&
          (user ? (
            <PhotoUploader venueId={venueId} onDone={() => setAdding(false)} />
          ) : (
            <CourtsSignIn redirectTo={`/courts/${venueId}`} reason="Sign in to share a photo." />
          ))}
      </Modal>
    </section>
  );
}

/** Resize to at most PHOTO_MAX_EDGE on the long side and encode as WebP (JPEG fallback). */
async function shrink(file: File): Promise<{ blob: Blob; type: "image/webp" | "image/jpeg"; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const encode = (type: string, q: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  let blob = await encode("image/webp", 0.82);
  let type: "image/webp" | "image/jpeg" = "image/webp";
  // Safari < 17 can't encode WebP and silently returns PNG.
  if (!blob || blob.type !== "image/webp") {
    blob = await encode("image/jpeg", 0.85);
    type = "image/jpeg";
  }
  if (!blob) throw new Error("Couldn't process that image.");
  return { blob, type, width, height };
}

function PhotoUploader({ venueId, onDone }: { venueId: string; onDone: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [credit, setCredit] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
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
  };

  async function send() {
    if (!file) return;
    setState("sending");
    setError(null);
    try {
      const img = await shrink(file);
      if (img.blob.size > PHOTO_MAX_BYTES) throw new Error("That photo is too large even after resizing.");
      const start = await courtsApi<{ id: number; path: string; token: string }>(`/api/courts/${venueId}/photos`, "POST", {
        caption, credit_name: credit, type: img.type, width: img.width, height: img.height,
      });
      if (!start.ok) throw new Error(start.error);
      const { error: upError } = await supabase.storage
        .from(VENUE_PHOTOS_BUCKET)
        .uploadToSignedUrl(start.data.path, start.data.token, img.blob, { contentType: img.type });
      if (upError) throw new Error("The upload failed. Please try again.");
      const done = await courtsApi(`/api/courts/${venueId}/photos`, "PATCH", { id: start.data.id });
      if (!done.ok) throw new Error(done.error);
      setState("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
      setState("idle");
    }
  }

  const inputCls =
    "w-full rounded-lg border border-[#22304a] bg-[#0B111C] px-3 py-2 text-sm text-white placeholder:text-[#4A5A78] focus:border-[#00C8DC]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/40";
  const labelCls = "mb-1 block text-[10px] font-bold uppercase tracking-[0.15em] text-[#8A9BBA]";

  if (state === "sent") {
    return (
      <div className="space-y-4" role="status">
        <p className="text-sm text-white">Thanks! Your photo was sent.</p>
        <p className="text-sm text-[#8A9BBA]">It appears on this page once an admin approves it.</p>
        <button type="button" onClick={onDone}
          className="rounded-full border border-[#22304a] px-4 py-2 text-xs font-bold uppercase tracking-[0.15em] text-white hover:border-[#00C8DC]/50 hover:text-[#00C8DC]">
          Done
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
      <button type="button" onClick={() => fileRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files?.[0] ?? null);
        }}
        className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-dashed border-[#687FA3]/30 bg-[#0B111C] transition-colors hover:border-[#00C8DC]/50">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Selected photo" className="h-full w-full object-cover" />
        ) : (
          <span className="flex flex-col items-center gap-2 text-sm text-[#8A9BBA]">
            <Camera className="h-7 w-7" /> Tap to choose a photo
          </span>
        )}
      </button>
      <div>
        <label htmlFor="photo-caption" className={labelCls}>Caption <span className="normal-case tracking-normal text-[#687FA3]">(optional)</span></label>
        <input id="photo-caption" value={caption} maxLength={PHOTO_LIMITS.caption} onChange={(e) => setCaption(e.target.value)}
          placeholder="Court 3 at night" className={inputCls} />
      </div>
      <div>
        <label htmlFor="photo-credit" className={labelCls}>Credit <span className="normal-case tracking-normal text-[#687FA3]">(optional)</span></label>
        <input id="photo-credit" value={credit} maxLength={PHOTO_LIMITS.credit} onChange={(e) => setCredit(e.target.value)}
          placeholder="Your name or handle" className={inputCls} />
      </div>
      <p className="text-xs text-[#687FA3]">
        Only share photos you took. Avoid close-ups of people. Photos are checked by an admin before they appear.
      </p>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button type="button" onClick={() => void send()} disabled={!file || state === "sending"}
        className="rounded-full bg-[#00C8DC] px-5 py-2 text-xs font-bold uppercase tracking-[0.15em] text-[#0E1523] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60">
        {state === "sending" ? "Uploading…" : "Send photo"}
      </button>
    </div>
  );
}
