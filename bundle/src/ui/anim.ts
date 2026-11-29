// Animated values, made the way Discord's React Native allows.
// `new Animated.Value()` fails in Discord's build ("Function is not a constructor"), so Bloom uses
// React Native's own useAnimatedValue hook when it's there, then other ways, and finally returns
// null: callers then draw without animation instead of failing.
import { react, rn } from "../react";
import { report } from "../report";

function makeValue(initial: number): any {
  const { Animated } = rn();
  try {
    return new Animated.Value(initial);
  } catch {
    // not constructible here
  }
  try {
    const v = Animated.Value(initial);
    if (v && typeof v.setValue === "function") return v;
  } catch {
    // not callable either
  }
  return null;
}

export function useAnimValue(start: number): any {
  const R = react();
  // An animated value can never start as undefined or NaN.
  const initial = typeof start === "number" && isFinite(start) ? start : 0;
  const kit = rn();
  if (typeof kit.useAnimatedValue === "function") {
    report.animHow = "hook";
    return kit.useAnimatedValue(initial);
  }
  const ref = R.useRef(undefined as any);
  if (ref.current === undefined) {
    ref.current = makeValue(initial);
    report.animHow = ref.current ? "value" : "none";
  }
  return ref.current;
}
