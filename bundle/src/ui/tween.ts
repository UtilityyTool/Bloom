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
/** A spring: `omega` how fast (radians per second), `zeta` how damped (1 = no bounce). */
export type Spring = { omega: number; zeta: number };
/** Bottom sheets: settles in about a third of a second without bouncing. */
export const sheetSpring: Spring = { omega: 14, zeta: 1 };

/** A CSS-style cubic-bezier curve (the same curves Material 3 specifies). */
export function bezier(x1: number, y1: number, x2: number, y2: number): Easing {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const xAt = (u: number) => ((ax * u + bx) * u + cx) * u;
  const yAt = (u: number) => ((ay * u + by) * u + cy) * u;
  const dxAt = (u: number) => (3 * ax * u + 2 * bx) * u + cx;
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    let u = t;
    for (let i = 0; i < 6; i++) {
      const d = dxAt(u);
      if (Math.abs(d) < 1e-6) break;
      u -= (xAt(u) - t) / d;
    }
    u = Math.min(1, Math.max(0, u));
    return yAt(u);
  };
}

/** Material 3 "emphasized decelerate": for things arriving on screen (sheets sliding up). */
export const emphasizedIn: Easing = bezier(0.05, 0.7, 0.1, 1.0);
/** Material 3 "emphasized accelerate": for things leaving the screen. */
export const emphasizedOut: Easing = bezier(0.3, 0.0, 0.8, 0.15);
/** Material 3 "standard": small moves inside a component (switch thumbs). */
export const standard: Easing = bezier(0.2, 0.0, 0, 1.0);
/**
 * Discord's own page slide, measured frame by frame from its Settings page opening (~310 ms):
 * near-steady speed that slows into place. Bloom's sheet uses this so it feels native to Discord.
 */
export const discordIn: Easing = bezier(0.35, 0.35, 0.65, 1.0);
/** The same motion in reverse, for closing. */
export const discordOut: Easing = bezier(0.35, 0.0, 0.65, 0.65);
/** Kept for compatibility; now the calm Material 3 curve, no overshoot. */
export const springOut: Easing = emphasizedIn;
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
export function useTween(initial: number, styleFor: (v: number) => any, onValue?: (v: number) => void) {
  const R = react();
  const ref = R.useRef(null as any);
  const value = R.useRef(initial);
  const job = R.useRef(null as any);
  const [, setTick] = R.useState(0);
  const native = R.useRef(true);

  const apply = (v: number) => {
    value.current = v;
    if (onValue) onValue(v);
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

  /** Jump straight to a value (follows a finger while dragging). */
  const set = (v: number) => {
    cancel(job.current);
    apply(v);
  };

  /**
   * Move to `target` like a spring, starting at `velocity` (units per second, e.g. a finger's
   * fling speed), so a flick carries on naturally. Never overshoots.
   */
  const spring = (target: number, velocity: number, cfg: Spring, done?: () => void) => {
    cancel(job.current);
    let x = value.current;
    let v = velocity;
    let last = now();
    const k = cfg.omega * cfg.omega;
    const c = 2 * cfg.zeta * cfg.omega;
    const sign = Math.sign(target - x) || 1;
    const step = () => {
      const t = now();
      let dt = Math.min(0.064, (t - last) / 1000);
      last = t;
      // Small fixed steps keep the maths steady on slow frames.
      while (dt > 0) {
        const h = Math.min(dt, 1 / 240);
        v += (-k * (x - target) - c * v) * h;
        x += v * h;
        dt -= h;
      }
      const passed = (target - x) * sign <= 0;
      if (passed || (Math.abs(x - target) < 0.5 && Math.abs(v) < 20)) {
        apply(target);
        if (done) done();
        return;
      }
      apply(x);
      job.current = frame(step);
    };
    job.current = frame(step);
  };

  return { ref, style: styleFor(value.current), to, loop, set, spring, value };
}
