// Bloom's own motion: short, frame-by-frame tweens.
//
// Discord's copies of Animated and Reanimated can't be used, so Bloom animates its own views:
// every frame it computes the next value and hands it straight to the native view with
// setNativeProps (no React re-render). Where setNativeProps isn't available, it re-renders only
// the one small view being animated. Animations are short (≤ 320 ms), so this stays light.

import { react } from "../react";

declare const requestAnimationFrame: (cb: (t: number) => void) => any;
declare const cancelAnimationFrame: (id: any) => void;

export type Easing = (t: number) => number;

/** Material 3 "expressive" entry: fast start, small overshoot, settles. */
export const springOut: Easing = (t) => {
  const c1 = 1.25;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const easeOut: Easing = (t) => 1 - Math.pow(1 - t, 3);
export const easeIn: Easing = (t) => t * t * t;
export const linear: Easing = (t) => t;

const now = () => (typeof globalThis !== "undefined" && (globalThis as any).performance?.now ? (globalThis as any).performance.now() : Date.now());
const frame = (cb: () => void): any =>
  typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : setTimeout(cb, 16);
const cancel = (id: any) => {
  try {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(id);
    else clearTimeout(id);
  } catch {
    // ignore
  }
};

/**
 * A value that animates. `styleFor(v)` turns the value into the view's animated style.
 * Returns the ref to put on the view, the current style (for the first render), and `to()`.
 */
export function useTween(initial: number, styleFor: (v: number) => any) {
  const R = react();
  const ref = R.useRef(null as any);
  const value = R.useRef(initial);
  const job = R.useRef(null as any);
  const [, setTick] = R.useState(0);
  const native = R.useRef(true);

  const apply = (v: number) => {
    value.current = v;
    const view = ref.current;
    if (native.current && view && typeof view.setNativeProps === "function") {
      try {
        view.setNativeProps({ style: styleFor(v) });
        return;
      } catch {
        native.current = false;
      }
    }
    // Fallback: re-render just this view.
    setTick((n: number) => n + 1);
  };

  const to = (target: number, ms: number, ease: Easing, done?: () => void) => {
    cancel(job.current);
    const from = value.current;
    const start = now();
    const step = () => {
      const t = Math.min(1, (now() - start) / ms);
      apply(from + (target - from) * ease(t));
      if (t < 1) job.current = frame(step);
      else if (done) done();
    };
    job.current = frame(step);
  };

  R.useEffect(() => () => cancel(job.current), []);

  /** A loop from 0 to 1 every `ms`, until stopped (for the spinner). */
  const loop = (ms: number) => {
    cancel(job.current);
    const start = now();
    const step = () => {
      apply(((now() - start) % ms) / ms);
      job.current = frame(step);
    };
    job.current = frame(step);
    return () => cancel(job.current);
  };

  return { ref, style: styleFor(value.current), to, loop };
}
