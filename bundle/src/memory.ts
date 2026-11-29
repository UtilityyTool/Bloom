// Memory readings.
// Today this is the JavaScript engine's heap (Hermes): Discord's own JavaScript plus Bloom's,
// readable without help. The whole app's memory (images, video, graphics) needs Android itself,
// so it comes from the loader in a later update.

import { report } from "./report";

declare const globalThis: Record<string, any>;

const MB = 1024 * 1024;

function stats(): any {
  try {
    return globalThis.HermesInternal?.getInstrumentedStats?.() ?? null;
  } catch {
    return null;
  }
}

/** Memory in use by JavaScript, and how much the engine has set aside for it, in MB. */
export function jsHeap(): { usedMB: number; reservedMB: number } | null {
  const s = stats();
  if (!s) return null;
  const used = s.js_allocatedBytes;
  const reserved = s.js_heapSize;
  if (typeof used !== "number" || used <= 0) {
    return typeof reserved === "number" && reserved > 0 ? { usedMB: Math.round(reserved / MB), reservedMB: Math.round(reserved / MB) } : null;
  }
  return { usedMB: Math.round(used / MB), reservedMB: Math.round((typeof reserved === "number" ? Math.max(reserved, used) : used) / MB) };
}

/** The number for the status pill. */
export function jsHeapMB(): number | null {
  const h = jsHeap();
  return h ? h.usedMB : null;
}

/**
 * Asks the JavaScript engine to clean up memory nothing uses any more, then says how much that
 * freed. Uses whichever clean-up call this build of the engine offers.
 */
export function tryFreeMemory(): string {
  const before = jsHeap();
  let how = "";
  try {
    if (typeof globalThis.gc === "function") {
      globalThis.gc();
      how = "gc";
    } else if (typeof globalThis.HermesInternal?.collectGarbage === "function") {
      globalThis.HermesInternal.collectGarbage();
      how = "HermesInternal";
    }
  } catch (e) {
    how = "failed";
  }
  report.gcHow = how || "none";
  if (!how || how === "failed") return "Can't free memory here yet";
  const after = jsHeap();
  if (!before || !after) return "Done";
  const freed = before.usedMB - after.usedMB;
  return freed > 0 ? `Freed ${freed} MB` : "Nothing left to free";
}
