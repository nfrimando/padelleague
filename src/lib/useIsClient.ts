"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** false during SSR and hydration, true after: for client-only rendering without a setState-in-effect. */
export function useIsClient(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}
