// Discord's own copy of React and React Native. Bloom draws with these, so its UI is native
// React Native, not a web view.
//
// Discord's build doesn't always load React Native's catalog module (the one that lists View,
// Text...). So each building block is found on its own, by a shape it always has, with the
// catalog used first when it does exist. Optional pieces have simple fallbacks.

import { countExports, findExports, hasOwn } from "./metro";
import { mainRenderer } from "./renderer";
import { report } from "./report";

let React: any = null;
let kit: any = null;

// Only the real React package carries these internals (React 19 name first, older name second).
const INTERNALS = [
  "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE",
  "__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED",
];

const looksLikeReact = (e: any) =>
  typeof e.createElement === "function" &&
  typeof e.useState === "function" &&
  typeof e.useEffect === "function" &&
  typeof e.useRef === "function" &&
  typeof e.version === "string";

const internalsOf = (e: any) => {
  for (const k of INTERNALS) if (hasOwn(e, k)) return e[k];
  return undefined;
};

export function react(): any {
  if (React) return React;
  // Discord bundles more than one React. The right one is the one its renderer uses:
  //  1. exact: the React whose internals the renderer announced (see renderer.ts);
  //  2. else the same version as the renderer;
  //  3. else the first one loaded that has React's internals.
  const r = mainRenderer();
  report.rendererVersion = r?.version ? String(r.version) : "";
  report.reactCopies = countExports((e) => looksLikeReact(e) && internalsOf(e) !== undefined);
  if (r && r.currentDispatcherRef) {
    React = findExports((e) => looksLikeReact(e) && internalsOf(e) === r.currentDispatcherRef, true);
    if (React) report.reactHow = "renderer";
  }
  if (!React && r && r.version) {
    React = findExports((e) => looksLikeReact(e) && e.version === r.version && internalsOf(e) !== undefined, true);
    if (React) report.reactHow = "version";
  }
  if (!React) {
    React = findExports((e) => looksLikeReact(e) && internalsOf(e) !== undefined, true);
    if (React) report.reactHow = "first";
  }
  if (React) report.reactVersion = React.version;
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
  {
    name: "Modal",
    test: (e) =>
      (!!e.defaultProps && hasOwn(e.defaultProps, "hardwareAccelerated")) ||
      named("Modal")(e) ||
      (typeof e === "function" && e.name === "Modal"),
    optional: true,
  },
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
  {
    name: "BackHandler",
    test: (e) => typeof e.addEventListener === "function" && typeof e.exitApp === "function",
    optional: true,
  },
  { name: "useAnimatedValue", test: (e) => typeof e === "function" && e.name === "useAnimatedValue", optional: true },
];

/** Whether Discord ships Reanimated (smooth, UI-thread animation) that Bloom could use. */
export function checkReanimated(): void {
  try {
    const re = findExports(
      (e) => typeof e.useSharedValue === "function" && typeof e.useAnimatedStyle === "function" && typeof e.withSpring === "function",
      true,
    );
    report.reanimated = re ? `yes${re.default && re.default.View ? " (with View)" : ""}` : "no";
  } catch {
    report.reanimated = "error";
  }
}

export function rn(): any {
  if (kit) return kit;
  // Oldest first: React Native's own pieces load early; look-alikes from a second React load later.
  const catalog = findExports((e) => hasOwn(e, "View") && hasOwn(e, "Text") && hasOwn(e, "Animated"), true);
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
    if (!value) value = findExports(piece.test, true);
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
  // useAnimatedValue stays absent when missing: ui/anim.ts handles that.

  // Keep the catalog too, for pieces Bloom reaches for rarely (like the device event emitter).
  Object.defineProperty(found, "__catalog", { value: catalog, enumerable: false });
  kit = found;
  return kit;
}

// JSX support: <View /> turns into h(View, ...). Frag stands in for React.Fragment.
export const Frag = { bloomFragment: true };

export function h(type: any, props: any, ...children: any[]): any {
  const R = react();
  for (let i = 0; i < children.length; i++) children[i] = cleanChild(children[i], type);
  return R.createElement(type === Frag ? R.Fragment : type, props, ...children);
}

/**
 * React can only draw text, numbers, elements and lists. If anything else ends up as a child
 * (Discord returned a translation object once), drop it and note where, instead of failing.
 */
function cleanChild(child: any, parent: any): any {
  if (child == null || typeof child !== "object") return child;
  if (Array.isArray(child)) return child.map((c) => cleanChild(c, parent));
  if (child.$$typeof) return child;
  try {
    const name = typeof parent === "string" ? parent : parent?.displayName ?? parent?.name ?? "?";
    const where = `${name}: {${Object.keys(child).slice(0, 5).join(", ")}}`;
    if (report.badChildren.indexOf(where) < 0 && report.badChildren.length < 6) report.badChildren.push(where);
  } catch {
    // ignore
  }
  return null;
}
