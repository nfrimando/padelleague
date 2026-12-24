"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { shrinkPhoto } from "@/lib/shrinkPhoto";

/**
 * Optional applicant photo: resized and square-cropped in the browser, then uploaded.
 * Calls `onChange` with the stored URL (or null).
 */
export default function PhotoField({
  onChange,
  hint = "A face photo helps the members you pick recognise you.",
}: {
  onChange: (url: string | null) => void;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handle(file: File) {
    setError(null);
    setUploading(true);
    try {
      // Resize in the browser; if it can't decode the file, send it as is (the server checks it).
      let upload: File = file;
      try {
        const shrunk = await shrinkPhoto(file, { maxEdge: 800, square: true });
        const ext = shrunk.type === "image/webp" ? "webp" : "jpg";
        upload = new File([shrunk.blob], `photo.${ext}`, { type: shrunk.type });
      } catch {
        /* keep the original */
      }
      setPreview(URL.createObjectURL(upload));
      const form = new FormData();
      form.append("file", upload);
      const res = await fetch("/api/membership/upload-image", { method: "POST", body: form });
      const json = (await res.json()) as { imageUrl?: string; error?: string };
      if (!res.ok || !json.imageUrl) throw new Error(json.error ?? "Upload failed.");
      onChange(json.imageUrl);
    } catch {
      setError("The photo didn't upload. You can still send the application without one.");
      setPreview(null);
      onChange(null);
    } finally {
      setUploading(false);
    }
  }

  function clear() {
    setPreview(null);
    setError(null);
    onChange(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="flex items-center gap-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handle(file);
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        aria-label={preview ? "Change photo" : "Add a photo"}
        className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[#687FA3]/30 transition-colors hover:border-[#00C8DC]/50 disabled:cursor-not-allowed cursor-pointer"
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- local blob preview
          <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <Camera className="h-7 w-7 text-[#687FA3]" />
        )}
        {uploading && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/50">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          </span>
        )}
      </button>
      <div className="min-w-0 flex-1 text-xs leading-relaxed text-[#8A9BB8]">
        {uploading ? (
          <p>Uploading…</p>
        ) : preview ? (
          <button type="button" onClick={clear} className="text-[#8A9BB8] hover:text-red-300 cursor-pointer">
            Remove photo
          </button>
        ) : (
          <p>{hint}</p>
        )}
        {error && <p className="mt-1 text-amber-300">{error}</p>}
      </div>
    </div>
  );
}
