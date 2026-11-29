// Smooth motion through Reanimated, which Discord ships.
//
// Reanimated normally needs specially compiled "worklet" functions. Bloom avoids those entirely and
// only uses Reanimated's ready-made animations: entering/exiting (slide, fade) and layout
// transitions (a view gliding to its new size/position). Those run on the UI thread, so they stay
// smooth even while Discord's JavaScript is busy. If anything here is missing, callers draw without
// motion instead.

import { findExports } from "./metro";
import { rn } from "./react";
import { report } from "./report";

export type Motion = {
  View: any;
  Image: any;
  sheetIn: any;
  sheetOut: any;
  fadeIn: any;
  fadeOut: any;
  glide: any;
};

let cached: Motion | null | undefined;

function build(fn: () => any): any {
  try {
    return fn() ?? undefined;
  } catch {
    return undefined;
  }
}

export function motion(): Motion | null {
  if (cached !== undefined) return cached;
  cached = null;
  try {
    const re = findExports(
      (e) =>
        typeof e.useSharedValue === "function" &&
        typeof e.createAnimatedComponent === "function" &&
        (!!e.SlideInDown || !!e.FadeIn),
      true,
    );
    if (!re) {
      report.motion = "no reanimated";
      return cached;
    }
    const { View, Image } = rn();
    const AView = build(() => re.default?.View) ?? build(() => re.createAnimatedComponent(View));
    const AImage = build(() => re.default?.Image) ?? build(() => re.createAnimatedComponent(Image));
    if (!AView) {
      report.motion = "no animated view";
      return cached;
    }
    const Glide = re.LinearTransition ?? re.Layout;
    cached = {
      View: AView,
      Image: AImage ?? Image,
      // Material 3 expressive: a quick spring with a small, friendly overshoot.
      sheetIn: build(() => re.SlideInDown.springify().damping(20).stiffness(240)),
      sheetOut: build(() => re.SlideOutDown.duration(200)),
      fadeIn: build(() => re.FadeIn.duration(180)),
      fadeOut: build(() => re.FadeOut.duration(160)),
      glide: build(() => Glide.springify().damping(18).stiffness(260)),
    };
    report.motion = `reanimated (${["sheetIn", "sheetOut", "fadeIn", "fadeOut", "glide"].filter((k) => (cached as any)[k]).join(", ")})`;
  } catch (e) {
    report.motion = `error: ${e instanceof Error ? e.message : String(e)}`.slice(0, 120);
    cached = null;
  }
  return cached;
}
