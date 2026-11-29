// Saving Bloom's settings on the phone, so they're still there after Discord restarts.
//
// Bloom uses the same key-value storage Discord's JavaScript already has loaded (React Native's
// AsyncStorage), under its own key, "bloom.settings". Nothing of Discord's is read or changed.
// If no storage is found, settings last until Discord closes and the report says so.

import { findExports } from "./metro";
import { note, report } from "./report";

const KEY = "bloom.settings";
let store: any = null;
let cache: Record<string, any> = {};
let loaded = false;
const waiting: Array<() => void> = [];

function storage(): any {
  if (store) return store;
  // Not cached when missing: Discord may not have loaded its storage yet.
  store =
    findExports(
      (e: any) => typeof e.getItem === "function" && typeof e.setItem === "function" && typeof e.removeItem === "function" && typeof e.multiGet === "function",
      true,
    ) ?? null;
  report.storage = store ? "found" : "none (settings last until Discord closes)";
  return store;
}

/** Loads saved settings once. `done` runs when they're ready (or right away if already). */
export function loadSettings(done?: () => void): void {
  if (loaded) {
    done?.();
    return;
  }
  if (done) waiting.push(done);
  if (waiting.length > 1) return; // already loading
  const finish = () => {
    loaded = true;
    for (const fn of waiting.splice(0)) {
      try {
        fn();
      } catch (e) {
        note(e, "settings");
      }
    }
  };
  try {
    const s = storage();
    if (!s) return finish();
    Promise.resolve(s.getItem(KEY))
      .then((text: any) => {
        if (typeof text === "string" && text) cache = JSON.parse(text) || {};
      })
      .catch((e: any) => note(e, "settings load"))
      .then(finish);
  } catch (e) {
    note(e, "settings load");
    finish();
  }
}

export function getSetting<T>(name: string, fallback: T): T {
  return name in cache ? (cache[name] as T) : fallback;
}

export function setSetting(name: string, value: any): void {
  cache[name] = value;
  try {
    const s = storage();
    if (s) Promise.resolve(s.setItem(KEY, JSON.stringify(cache))).catch((e: any) => note(e, "settings save"));
  } catch (e) {
    note(e, "settings save");
  }
}
