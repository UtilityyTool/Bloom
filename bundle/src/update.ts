// Bloom updates inside Discord.
//
// Bloom checks GitHub for a newer version a few seconds after Discord starts (and again when the
// menu opens, at most every ten minutes). When there is one:
//  - a pop-up asks "Update now" or "Later" (Later = not again until Discord restarts);
//  - the Bloom button in the profile bar gets a small update badge, which stays until updated;
//  - the menu shows an "Update Bloom" card.
// "Update now" asks Bloom's loader (the part inside Discord's app) to download the new version and
// reload Discord's screens with it. A loader from before this feature can't do that, so then Bloom
// says how to finish instead.

import { emit } from "./bus";
import { nativeModule, showToast } from "./native";
import { note, report } from "./report";

declare const globalThis: Record<string, any>;

const INFO_URL = "https://github.com/UtilityyTool/Bloom/releases/download/test-build/bundle.json";
const CHECK_EVERY_MS = 10 * 60 * 1000;

export const updates = {
  current: "",
  /** The newer version waiting on GitHub, or "" if Bloom is up to date. */
  available: "",
  /** True from "Update now" until Discord reloads (or it fails). */
  updating: false,
  lastCheck: 0,
};

/** Compares "0.5.10" with "0.5.9" the way people expect. */
export function newer(a: string, b: string): boolean {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

/** What the loader inside Discord's app can do (set by loaders from 0.4.0 on). */
function loader(): { loader?: string; commands?: string[] } {
  return globalThis.__bloomEnv || {};
}

export function canUpdateNow(): boolean {
  const cmds = loader().commands;
  return Array.isArray(cmds) && cmds.indexOf("update") >= 0;
}

export function checkForUpdate(force = false): void {
  if (!force && Date.now() - updates.lastCheck < CHECK_EVERY_MS) return;
  updates.lastCheck = Date.now();
  try {
    const f = globalThis.fetch;
    if (typeof f !== "function") return;
    f(INFO_URL, { headers: { "Cache-Control": "no-cache" } })
      .then((r: any) => (r && r.ok ? r.json() : null))
      .then((info: any) => {
        const v = info && typeof info.version === "string" ? info.version : "";
        report.updateCheck = v ? `latest ${v}` : "no info";
        const next = v && newer(v, updates.current) ? v : "";
        if (next !== updates.available) {
          updates.available = next;
          emit("update", next);
        }
      })
      .catch((e: any) => {
        report.updateCheck = "offline";
        note(e, "update check");
      });
  } catch (e) {
    note(e, "update check");
  }
}

/** "Update now". */
export function updateNow(): void {
  if (updates.updating) return;
  if (!canUpdateNow()) {
    showToast("This Bloom needs one repair first: open Bloom Manager and tap Repair. After that, updates are one tap.");
    return;
  }
  try {
    const toast = nativeModule("ToastAndroid");
    // The loader listens for this exact message and handles it instead of showing it.
    toast.show("\u0001bloom:update", 0);
    updates.updating = true;
    emit("update", updates.available);
    // If Discord hasn't reloaded after a while, let the user try again.
    setTimeout(() => {
      if (!updates.updating) return;
      updates.updating = false;
      emit("update", updates.available);
    }, 45000);
  } catch (e) {
    note(e, "update now");
    showToast("Bloom couldn't start the update. Try again in a moment.");
  }
}

export function startUpdateChecks(version: string): void {
  updates.current = version;
  report.loaderInfo = JSON.stringify(loader());
  setTimeout(() => checkForUpdate(true), 8000);
}
