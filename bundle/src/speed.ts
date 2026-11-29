// What the Speed switches actually do inside Discord.
//
// Block crash tracking: Discord's JavaScript reports crashes and errors through the Sentry library.
// Bloom finds Sentry's client among Discord's loaded code and tells it to drop every report while
// the switch is on (and to send again when it's off). Nothing else in Discord changes.
//
// Calmer animations: Discord already has its own "play GIFs / animated emoji" settings. This build
// looks for them and lists what it finds in the report, so the next build can flip them for you.

import { findExports } from "./metro";
import { note, report } from "./report";

let sentryClient: any = null;
let saved: { enabled?: any; beforeSend?: any; sampleRate?: any } | null = null;

function findSentry(): any {
  if (sentryClient) return sentryClient;
  const hub = findExports(
    (e: any) => typeof e.captureException === "function" && (typeof e.getClient === "function" || typeof e.getCurrentHub === "function"),
  );
  if (!hub) return null;
  try {
    sentryClient = (typeof hub.getClient === "function" && hub.getClient()) || hub.getCurrentHub?.()?.getClient?.() || null;
  } catch (e) {
    note(e, "sentry");
  }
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

/** Lists Discord's own animation settings it can see (names only), for the next build. */
export function lookForAnimationSettings(): void {
  if (report.calmHints) return;
  const hits: string[] = [];
  const pattern = /gifautoplay|animateemoji|animatestickers|autoplaygif|animatedemoji|reducedmotion/i;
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
export function applySpeed(on: Record<string, boolean>): void {
  blockCrashTracking(!!on.tracking);
  if (on.calm) lookForAnimationSettings();
}
