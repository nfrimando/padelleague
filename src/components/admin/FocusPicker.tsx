"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";

export type Focus = { x: number; y: number };

export type FocusPreview = {
  label: string;
  /** CSS aspect-ratio, e.g. "4 / 1". */
  aspect: string;
  /** Preview width in rem (height follows the aspect). */
  width: number;
  round?: boolean;
};

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Pick the part of a photo that must stay in view. Tap or drag on the photo (arrow keys work too);
 * the previews show every crop the photo appears in, using CSS object-position, so they match
 * the site exactly.
 */
export function FocusPicker({
  src,
  value,
  onChange,
  previews,
}: {
  src: string;
  value: Focus;
  onChange: (focus: Focus) => void;
  previews: FocusPreview[];
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const place = (e: PointerEvent<HTMLDivElement>) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || r.width === 0 || r.height === 0) return;
    onChange({ x: clamp(((e.clientX - r.left) / r.width) * 100), y: clamp(((e.clientY - r.top) / r.height) * 100) });
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    onChange({ x: clamp(value.x + d[0]), y: clamp(value.y + d[1]) });
  };

  const position = `${value.x}% ${value.y}%`;

  return (
    <div className="space-y-3">
      <div className="flex justify-center rounded-xl bg-black/60">
        <div
          ref={boxRef}
          role="slider"
          tabIndex={0}
          aria-label="Focus point: tap the part of the photo to keep in view"
          aria-valuenow={value.x}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={`${value.x}% across, ${value.y}% down`}
          onKeyDown={onKey}
          onPointerDown={(e) => {
            dragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            place(e);
          }}
          onPointerMove={(e) => dragging.current && place(e)}
          onPointerUp={() => (dragging.current = false)}
          onPointerCancel={() => (dragging.current = false)}
          className="relative inline-block cursor-crosshair touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00C8DC]/60"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" draggable={false} className="block max-h-[22rem] w-auto max-w-full" />
          {/* Crosshair */}
          <div className="pointer-events-none absolute inset-0" aria-hidden>
            <div className="absolute top-0 bottom-0 w-px bg-white/40" style={{ left: `${value.x}%` }} />
            <div className="absolute left-0 right-0 h-px bg-white/40" style={{ top: `${value.y}%` }} />
            <div
              className="absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_rgba(0,200,220,0.9),0_2px_8px_rgba(0,0,0,0.6)]"
              style={{ left: `${value.x}%`, top: `${value.y}%` }}
            />
          </div>
        </div>
      </div>
      <p className="text-[11px] text-slate-500">Tap or drag on the photo to set what stays in view. Arrow keys nudge it.</p>
      <div className="flex flex-wrap items-end gap-3">
        {previews.map((p) => (
          <figure key={p.label} className="space-y-1">
            <div
              className={`overflow-hidden border border-slate-700 bg-slate-950 ${p.round ? "rounded-full" : "rounded-lg"}`}
              style={{ width: `${p.width}rem`, aspectRatio: p.aspect }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="h-full w-full object-cover" style={{ objectPosition: position }} />
            </div>
            <figcaption className="text-[10px] text-slate-500">{p.label}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
