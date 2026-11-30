// What the Speed switches actually do inside Discord.
//
// Block crash tracking: Discord's JavaScript reports crashes and errors through the Sentry library.
// Bloom finds Sentry's client among Discord's loaded code and tells it to drop every report while
// the switch is on (and to send again when it's off). Nothing else in Discord changes.
//
// Calmer animations: turns on Discord's own Reduce Motion mode, which also stops animated emoji.

import { findExports } from "./metro";
import { loaderCommand } from "./native";
import { note, report } from "./report";

let sentryClient: any = null;
let saved: { enabled?: any; beforeSend?: any; sampleRate?: any } | null = null;

/**
 * Finds Sentry's client. Tries, in order: Sentry's own global record (__SENTRY__, used by every
 * Sentry version, laid out differently in v7 and v8), then Sentry's exported helpers.
 */
function findSentry(): any {
  if (sentryClient) return sentryClient;
  const tries: string[] = [];
  const g = (globalThis as any).__SENTRY__;
  if (g) {
    tries.push("global:" + Object.keys(g).slice(0, 6).join("/"));
    const pick = (x: any) => (x && typeof x.getOptions === "function" ? x : null);
    try {
      // v7: { hub }   v8: { version, [version]: { stack | defaultCurrentScope } }
      sentryClient =
        pick(g.hub?.getClient?.()) ||
        pick(g.hub?._stack?.[0]?.client) ||
        Object.keys(g)
          .map((k) => g[k])
          .filter((v) => v && typeof v === "object")
          .map((v: any) => pick(v.defaultCurrentScope?.getClient?.()) || pick(v.stack?.getClient?.()) || pick(v.defaultIsolationScope?.getClient?.()) || pick(v.hub?.getClient?.()))
          .find(Boolean) ||
        null;
    } catch (e) {
      note(e, "sentry global");
    }
  }
  if (!sentryClient) {
    const hub = findExports((e: any) => typeof e.captureException === "function" && typeof e.getClient === "function");
    try {
      sentryClient = hub?.getClient?.() || null;
    } catch (e) {
      note(e, "sentry exports");
    }
    tries.push(hub ? "exports:getClient" : "exports:none");
  }
  if (!sentryClient) {
    // Some setups only expose captureException; record what's there for the next build.
    const cap = findExports((e: any) => typeof e.captureException === "function");
    tries.push(cap ? "capture:" + Object.keys(cap).slice(0, 8).join("/") : "capture:none");
  }
  report.sentryHow = tries.join(" | ");
  return sentryClient;
}

/** Turns Discord's crash and error reports off (true) or back on (false). */
export function blockCrashTracking(on: boolean): void {
  try {
    const client = findSentry();
    const options = client && typeof client.getOptions === "function" ? client.getOptions() : null;
    if (!options) {
      report.tracking = "Sentry not found";
      return;
    }
    if (on) {
      if (!saved) saved = { enabled: options.enabled, beforeSend: options.beforeSend, sampleRate: options.sampleRate };
      options.enabled = false;
      options.sampleRate = 0;
      options.beforeSend = () => null; // drop every report
      report.tracking = "blocked";
    } else if (saved) {
      options.enabled = saved.enabled;
      options.beforeSend = saved.beforeSend;
      options.sampleRate = saved.sampleRate;
      saved = null;
      report.tracking = "allowed";
    } else {
      report.tracking = "allowed";
    }
  } catch (e) {
    note(e, "tracking");
    report.tracking = "failed";
  }
}

// ---- Calmer animations ----
// Discord has a built-in "Reduce Motion" mode (it also decides whether animated emoji play).
// Bloom turns it on while the switch is on, and puts back what it was when the switch goes off.

let motionBefore: boolean | null = null;

function reducedMotionApi(): any {
  return findExports((e: any) => typeof e.setPrefersReducedMotion === "function");
}

export function calmAnimations(on: boolean): void {
  // Paused: switching Discord's Reduce Motion from Bloom crashed Discord (0.5.4). Does nothing
  // until it's rebuilt safely.
  report.calm = on ? "paused (on)" : "paused";
  return;
  // eslint-disable-next-line no-unreachable
  try {
    const api = reducedMotionApi();
    if (!api) {
      report.calm = "reduce motion not found";
      return;
    }
    const manager = findExports((e: any) => e.ReducedMotionManager && typeof e.ReducedMotionManager.setEnabled === "function");
    if (on) {
      if (motionBefore === null) {
        const sys = findExports((e: any) => typeof e.isReducedMotionEnabledInSystem === "function");
        try {
          motionBefore = !!sys?.isReducedMotionEnabledInSystem?.();
        } catch {
          motionBefore = false;
        }
      }
      api.setPrefersReducedMotion(true);
      try {
        manager?.ReducedMotionManager?.setEnabled?.(true);
      } catch (e) {
        note(e, "calm manager");
      }
      report.calm = "on";
    } else if (motionBefore !== null) {
      api.setPrefersReducedMotion(motionBefore);
      try {
        manager?.ReducedMotionManager?.setEnabled?.(motionBefore);
      } catch (e) {
        note(e, "calm manager");
      }
      motionBefore = null;
      report.calm = "off";
    }
  } catch (e) {
    note(e, "calm");
    report.calm = "failed";
  }
}

/** Lists Discord's own animation and autoplay settings it can see (names only). */
export function lookForAnimationSettings(): void {
  if (report.calmHints) return;
  const hits: string[] = [];
  const pattern = /autoplay|gifplay|animateemoji|animatestickers|animatedemoji|playgif|stickeranimation/i;
  try {
    findExports((e: any) => {
      if (hits.length >= 12 || typeof e !== "object" || !e) return false;
      for (const k of Object.keys(e).slice(0, 80)) {
        if (pattern.test(k)) {
          const v = e[k];
          const what = typeof v === "function" ? "fn" : v && typeof v === "object" ? Object.keys(v).slice(0, 5).join("/") : String(v);
          const hit = `${k}:${what}`;
          if (hits.indexOf(hit) < 0) hits.push(hit);
        }
      }
      return hits.length >= 12;
    });
  } catch (e) {
    note(e, "calm hints");
  }
  report.calmHints = hits.join(", ") || "none";
}

/** Applies every switch from its saved position. */
export function applySpeed(on: Record<string, boolean>, limit?: string): void {
  blockCrashTracking(!!on.tracking);
  // These two run in the loader (it watches Discord going to the background).
  loaderCommand("set:background=" + (on.background ? "1" : "0"), "set");
  loaderCommand("set:guard=" + (on.guard ? "1" : "0"), "set");
  if (limit) loaderCommand("set:limit=" + limit, "set");
  calmAnimations(!!on.calm);
  lookForAnimationSettings();
}
