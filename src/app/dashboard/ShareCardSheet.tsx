"use client";

import { useState } from "react";
import { Check, Download, Link2, Loader2, Share2 } from "lucide-react";
import { Segmented, Sheet } from "@/components/admin/ui";
import { SITE_URL } from "@/lib/siteConfig";
import { SHARE_CARD_SIZES, shareCardUrl, type ShareCardFormat } from "@/lib/share/playerCard";

type Props = {
  open: boolean;
  onClose: () => void;
  playerId: string | number;
  nickname: string | null;
  /** Changes when the stats change, so a cached old card isn't served. */
  version: string;
};

const FORMATS: Array<{ value: Exclude<ShareCardFormat, "og">; label: string }> = [
  { value: "story", label: "Story" },
  { value: "post", label: "Post" },
];

/** Preview the shareable stats card and share it, download it or copy the profile link. */
export default function ShareCardSheet({ open, onClose, playerId, nickname, version }: Props) {
  const [format, setFormat] = useState<Exclude<ShareCardFormat, "og">>("story");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loaded, setLoaded] = useState<string | null>(null);

  const src = `${shareCardUrl(playerId, format)}&v=${encodeURIComponent(version)}`;
  const profileUrl = `${SITE_URL}/players/${encodeURIComponent(String(playerId))}`;
  const { width, height } = SHARE_CARD_SIZES[format];

  function download() {
    const a = document.createElement("a");
    a.href = `${src}&download=1`;
    a.download = `padel-league-${format}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function share() {
    setBusy(true);
    try {
      const blob = await (await fetch(src)).blob();
      const file = new File([blob], `padel-league-${format}.png`, { type: "image/png" });
      const data: ShareData = { files: [file], title: "My Padel League PH stats", url: profileUrl };
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share(data);
      } else {
        download();
      }
    } catch (err) {
      // AbortError = the person closed the share sheet.
      if ((err as Error)?.name !== "AbortError") {
        console.error("[share-card]", err);
        download();
      }
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(profileUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link", profileUrl);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Share my card"
      subtitle={`Shows your nickname${nickname ? ` (${nickname})` : ""} and stats, never your name or photo.`}
      footer={
        <>
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-slate-500 hover:text-white"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Link2 className="h-4 w-4" />}
            {copied ? "Copied" : "Copy link"}
          </button>
          <button
            type="button"
            onClick={download}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <Download className="h-4 w-4" /> Download
          </button>
          <button
            type="button"
            onClick={() => void share()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#00C8DC] px-4 py-2 text-sm font-bold text-[#0E1523] hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />} Share
          </button>
        </>
      }
    >
      <Segmented value={format} onChange={setFormat} options={FORMATS} ariaLabel="Card size" />
      <div className="flex justify-center">
        <div
          className="relative w-full max-w-[18rem] overflow-hidden rounded-2xl border border-slate-800 bg-[#0E1523]"
          style={{ aspectRatio: `${width} / ${height}` }}
        >
          {loaded !== src && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#00C8DC]" />
            </div>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={src}
            src={src}
            alt="Your share card"
            onLoad={() => setLoaded(src)}
            className={`h-full w-full object-cover transition-opacity ${loaded === src ? "opacity-100" : "opacity-0"}`}
          />
        </div>
      </div>
      <p className="text-center text-xs text-slate-500">
        {format === "story" ? "1080×1920, for Instagram or Facebook stories." : "1080×1350, for a feed post."} Updates within an hour of a new result.
      </p>
    </Sheet>
  );
}
