"use client";

import { useEffect, useState } from "react";

/** The sticky site nav's current height in px, for things that stick below it. */
export function useNavHeight(fallback = 64): number {
  const [height, setHeight] = useState(fallback);
  useEffect(() => {
    const nav = document.querySelector("nav");
    if (!nav) return;
    const update = () => setHeight(nav.getBoundingClientRect().height);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    return () => observer.disconnect();
  }, []);
  return height;
}
