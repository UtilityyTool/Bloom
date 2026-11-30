// Memory readings.
// Today this is the JavaScript engine's heap (Hermes): Discord's own JavaScript plus Bloom's,
// readable without help. The whole app's memory (images, video, graphics) needs Android itself,
// so it comes from the loader in a later update.

import { report } from "./report";
import { loaderCommand, nativeModule } from "./native";
import { findExports } from "./metro";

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

// ---- Whole-app memory (from Bloom's loader, 0.5.0 and newer) ----


export type AppMemory = {
  total: number; java: number; native: number; graphics: number; code: number; stack: number;
  other?: number; system?: number; swap?: number;
  lighter: string; lighterFreed?: number; lighterAt?: number; guard: string;
};

export const appMemory: { latest: AppMemory | null } = { latest: null };
let listeners: Array<() => void> = [];
let wanted = 0;
let subscribed = false;

function onReading(text: string): void {
  try {
    appMemory.latest = typeof text === "string" ? JSON.parse(text) : text;
    report.appMemory = `${appMemory.latest?.total} MB`;
    for (const fn of listeners.slice()) fn();
  } catch {
    // ignore a bad reading
  }
}

/** Listens on every loaded copy of React Native's device event emitter (Discord may ship two). */
function subscribe(): void {
  if (subscribed) return;
  let n = 0;
  findExports((e: any) => {
    if (typeof e.addListener === "function" && typeof e.emit === "function" && typeof e.removeAllListeners === "function" && typeof e.listenerCount === "function") {
      try {
        e.addListener("bloomMemory", onReading);
        n++;
      } catch {
        // skip this one
      }
    }
    return false;
  });
  subscribed = n > 0;
  report.appMemoryListeners = n;
}

let poll: any = null;
let lastText = "";

/** Reads the loader's newest reading from the toast feature's constants (loader 0.5.1+). */
function pollOnce(): void {
  try {
    const c = nativeModule("ToastAndroid")?.getConstants?.();
    const text = c && typeof c.bloom === "string" ? c.bloom : "";
    report.appMemoryHow = c ? (c.bloomLoader ? "constants" : "constants without loader data") : "no constants";
    if (text && text !== lastText) {
      lastText = text;
      onReading(text);
    }
  } catch (e) {
    report.appMemoryHow = "poll failed";
  }
}

/** Starts live readings (every 3 s) while something shows them; returns a stop function. */
export function watchAppMemory(onChange: () => void): () => void {
  subscribe();
  listeners.push(onChange);
  wanted++;
  if (wanted === 1) {
    loaderCommand("mem-on", "mem");
    poll = setInterval(pollOnce, 3000);
    setTimeout(pollOnce, 500);
  }
  return () => {
    listeners = listeners.filter((f) => f !== onChange);
    wanted = Math.max(0, wanted - 1);
    if (wanted === 0) {
      loaderCommand("mem-off", "mem");
      clearInterval(poll);
      poll = null;
    }
  };
}

/**
 * "Free up memory now" with loader 0.5.2+: asks the loader for the full clean-up and waits for its
 * result (up to 8 seconds). Calls back with a short message for the button.
 */
export function freeUpNow(done: (message: string) => void): boolean {
  if (!loaderCommand("lighten-now", "lighten")) return false;
  const since = appMemory.latest?.lighterAt ?? 0;
  let finished = false;
  const finish = (msg: string) => {
    if (finished) return;
    finished = true;
    stop();
    done(msg);
  };
  const stop = watchAppMemory(() => {
    const m = appMemory.latest;
    if (m && (m.lighterAt ?? 0) > since) {
      finish(m.lighterFreed && m.lighterFreed > 0 ? `Freed ${m.lighterFreed} MB` : "Already as light as it gets");
    }
  });
  setTimeout(() => finish("Done"), 8000);
  return true;
}
