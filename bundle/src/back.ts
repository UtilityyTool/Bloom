// The phone's back gesture while Bloom's menu is open.
//
// Android sends "back" to the app's JavaScript as a "hardwareBackPress" event. Discord's own
// screens listen for it too, and theirs answered first, so a swipe-back moved the Discord screen
// behind Bloom's menu instead of closing the menu. Bloom now stands in front: while its menu is
// open it takes that event itself (closes the menu) and Discord never sees it. When the menu is
// closed, every event passes straight through untouched.

import { findExports } from "./metro";
import { rn } from "./react";
import { note, report } from "./report";

let handler: (() => void) | null = null;
const wrapped = new Set<any>();

/** While `fn` is set, the back gesture calls it instead of reaching Discord. */
export function takeBack(fn: (() => void) | null): void {
  handler = fn;
  if (fn && wrapped.size === 0) guardEmitters(); // looked up once, on the first open
}

function guardEmitters(): void {
  try {
    const list: any[] = [];
    const catalog = rn();
    try {
      if (catalog && catalog.__catalog && catalog.__catalog.DeviceEventEmitter) list.push(catalog.__catalog.DeviceEventEmitter);
    } catch {
      // ignore
    }
    // Every loaded copy of React Native's device event emitter (Discord may ship two).
    findExports((e: any) => {
      if (e && typeof e.emit === "function" && typeof e.addListener === "function" && typeof e.removeAllListeners === "function" && typeof e.listenerCount === "function") {
        if (list.indexOf(e) < 0) list.push(e);
      }
      return false;
    });
    for (const em of list) guard(em);
    report.backGuards = wrapped.size;
  } catch (e) {
    note(e, "back guard");
  }
}

function guard(emitter: any): void {
  if (wrapped.has(emitter)) return;
  const original = emitter.emit;
  if (typeof original !== "function" || original.__bloom) return;
  const emit = function (this: any, name: string, ...rest: any[]) {
    if (handler && name !== "hardwareBackPress" && report.openEvents.length < 15 && report.openEvents.indexOf(name) < 0 && !/^(didUpdate|websocket|appState|keyboard|RCTNetwork|didReceiveNetwork)/i.test(name)) {
      report.openEvents.push(name);
    }
    if (handler && name === "hardwareBackPress") {
      report.backEvents += 1;
      try {
        handler();
      } catch (e) {
        note(e, "back");
      }
      return;
    }
    return original.apply(this, [name, ...rest]);
  };
  (emit as any).__bloom = true;
  emitter.emit = emit;
  wrapped.add(emitter);
}

