// Discord's own copy of React and React Native. Bloom draws with these, so its UI is native
// React Native, not a web view.
//
// Discord's build doesn't always load React Native's catalog module (the one that lists View,
// Text...). So each building block is found on its own, by a shape it always has, with the
// catalog used first when it does exist. Optional pieces have simple fallbacks.

import { findExports, hasOwn } from "./metro";
import { report } from "./report";

let React: any = null;
let kit: any = null;

export function react(): any {
  if (React) return React;
  React = findExports(
    (e) =>
      typeof e.createElement === "function" &&
      typeof e.useState === "function" &&
      typeof e.useEffect === "function" &&
      typeof e.useRef === "function",
  );
  report.react = !!React;
  if (!React) throw new Error("React not found");
  return React;
}

const named = (name: string) => (e: any) =>
  e.displayName === name ||
  (e.render && e.render.displayName === name) ||
  (e.type && (e.type.displayName === name || (e.type.render && e.type.render.displayName === name)));

/** What Bloom needs, how to recognise it, and whether it can do without it. */
const PIECES: Array<{ name: string; test: (e: any) => boolean; optional?: boolean }> = [
  { name: "View", test: named("View") },
  { name: "Text", test: named("Text") },
  { name: "Image", test: (e) => typeof e.getSize === "function" && typeof e.prefetch === "function" },
  { name: "Pressable", test: named("Pressable") },
  {
    name: "Animated",
    test: (e) => typeof e.timing === "function" && typeof e.spring === "function" && typeof e.Value === "function" && !!e.View,
  },
  { name: "Modal", test: (e) => !!e.defaultProps && hasOwn(e.defaultProps, "hardwareAccelerated"), optional: true },
  { name: "TextInput", test: named("TextInput"), optional: true },
  { name: "ScrollView", test: named("ScrollView"), optional: true },
  {
    name: "PanResponder",
    test: (e) => typeof e.create === "function" && typeof e._initializeGestureState === "function",
    optional: true,
  },
  {
    name: "Dimensions",
    test: (e) => typeof e.get === "function" && typeof e.set === "function" && typeof e.addEventListener === "function",
    optional: true,
  },
  { name: "Easing", test: (e) => typeof e.linear === "function" && typeof e.bezier === "function", optional: true },
];

export function rn(): any {
  if (kit) return kit;
  const catalog = findExports((e) => hasOwn(e, "View") && hasOwn(e, "Text") && hasOwn(e, "Animated"));
  const found: any = {};
  const missing: string[] = [];
  for (const piece of PIECES) {
    let value: any = null;
    if (catalog) {
      try {
        value = catalog[piece.name] ?? null;
      } catch {
        value = null;
      }
    }
    if (!value) value = findExports(piece.test);
    if (value) found[piece.name] = value;
    else if (!piece.optional) missing.push(piece.name);
    report.pieces[piece.name] = value ? (catalog ? "catalog" : "found") : piece.optional ? "fallback" : "missing";
  }
  report.reactNative = missing.length === 0;
  if (missing.length) {
    report.missing = missing;
    throw new Error(`missing ${missing.join(", ")}`);
  }

  // Simple stand-ins for the optional pieces.
  if (!found.ScrollView) found.ScrollView = found.View;
  if (!found.Easing) found.Easing = { linear: (t: number) => t };
  if (!found.Dimensions) found.Dimensions = { get: () => ({ width: 400, height: 900 }) };
  if (!found.PanResponder) found.PanResponder = { create: () => ({ panHandlers: {} }) };

  kit = found;
  return kit;
}

// JSX support: <View /> turns into h(View, ...). Frag stands in for React.Fragment.
export const Frag = { bloomFragment: true };

export function h(type: any, props: any, ...children: any[]): any {
  const R = react();
  return R.createElement(type === Frag ? R.Fragment : type, props, ...children);
}
