import { useSyncExternalStore } from "react";

/**
 * "Data changed" signal for pages that load in the browser. Saves call
 * refreshData(); every mounted client page then loads its data again
 * (the browser equivalent of revalidatePath + router.refresh).
 * Calls in the same tick are batched into one refresh.
 */

let version = 0;
let scheduled = false;
const listeners = new Set<() => void>();

export function refreshData(): void {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    version += 1;
    for (const listener of listeners) listener();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Changes whenever refreshData() runs; use as an effect dependency. */
export function useDataVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}
