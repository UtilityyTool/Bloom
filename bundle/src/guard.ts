// Repairs for things Bloom got wrong in earlier builds. Runs before Discord's own code.
//
// Bloom 0.5.4 switched Discord's Reduce Motion with true/false, but Discord stores that setting as
// a word ("auto", "reduce", …). Discord saved the false, and on the next start it handed that false
// to Android, which refused it and Discord crashed. This guard catches that hand-off: a true/false
// becomes the right word, so Discord starts again. Once Discord is up, Bloom also saves the setting
// back as "auto" (follow the phone), so the bad value is gone for good.

import { findExports, onDiscordStarted, onModuleLoaded } from "./metro";
import { note, report } from "./report";

let sawBoolean = false;
let guardedCount = 0;

function fixValue(v: any): any {
  if (typeof v === "boolean") {
    sawBoolean = true;
    return v ? "reduce" : "auto";
  }
  return v;
}

function makeGuard(fn: (...a: any[]) => any): (...a: any[]) => any {
  return function (this: any, v: any, ...rest: any[]) {
    return fn.call(this, fixValue(v), ...rest);
  };
}

function guardExports(exp: any): void {
  try {
    for (const target of [exp, exp && exp.default]) {
      if (!target || typeof target !== "object" && typeof target !== "function") continue;
      for (const name of ["handleSetPrefersReducedMotion", "setPrefersReducedMotion"]) {
        const fn = target[name];
        if (typeof fn !== "function" || fn.__bloomGuard) continue;
        // Built by a separate function: Discord's JavaScript engine shares a loop's variables
        // between closures made inside it, so a closure made right here would call the wrong one.
        const guarded = makeGuard(fn);
        (guarded as any).__bloomGuard = true;
        const desc = Object.getOwnPropertyDescriptor(target, name);
        if (desc && desc.writable) target[name] = guarded;
        else if (desc && desc.configurable) Object.defineProperty(target, name, { configurable: true, enumerable: !!desc.enumerable, writable: true, value: guarded });
        else if (!desc) target[name] = guarded;
        else continue;
        guardedCount++;
        report.motionGuard = `${guardedCount} guarded`;
      }
    }
  } catch (e) {
    note(e, "motion guard");
  }
}

export function installGuards(): void {
  onModuleLoaded(guardExports);
  onDiscordStarted(() =>
    setTimeout(() => {
      if (!sawBoolean) return;
      // Save a proper value so Discord no longer needs the guard.
      try {
        const api = findExports((e: any) => typeof e.setPrefersReducedMotion === "function");
        api?.setPrefersReducedMotion?.("auto");
        report.motionGuard += " · repaired";
      } catch (e) {
        note(e, "motion repair");
      }
    }, 3000),
  );
}
