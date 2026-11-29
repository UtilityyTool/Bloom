// Putting a Bloom item into the profile's bottom bar (Quests · Shop · Nitro · Settings).
//
// Discord's code is minified, so Bloom can't look the bar up by name. Instead:
//  1. Find it once by its labels. React's renderer tells Bloom after each screen update (through
//     the developer-tools slot, see renderer.ts). For the first few minutes, at most every two
//     seconds, Bloom looks through what's on screen for the bar's labels and remembers the view
//     that holds them, recognised by its style object.
//  2. Add the item. Discord builds its screens with React's JSX functions (jsx/jsxs). Bloom wraps
//     those, and when Discord builds a view with the bar's style, adds the Bloom item as its last
//     child. Every other call passes straight through after a single comparison.
//
// Nothing in Discord's files changes. If the bar can't be found, the floating button stays.

import { emit } from "./bus";
import { onModuleLoaded } from "./metro";
import { note, report } from "./report";

declare const globalThis: Record<string, any>;

const LABELS = ["Quests", "Shop", "Nitro", "Settings"];
const PROBE_FOR_MS = 4 * 60 * 1000;
const PROBE_EVERY_MS = 2000;
const MAX_NODES = 60000;

// What the probe found.
let barType: any = null; // the component Discord uses for the bar's container (React Native's View)
let barStyle: any = null; // a style object that only the bar's container uses
let makeItem: (() => any) | null = null;

let probeUntil = 0;
let lastProbe = 0;

export function setBarItem(factory: () => any): void {
  makeItem = factory;
}

export function startBarProbe(): void {
  probeUntil = Date.now() + PROBE_FOR_MS;
  report.bar = "looking";
}

/** Called by the renderer hook after every screen update; cheap unless a probe is due. */
export function onScreenUpdate(root: any): void {
  if (barStyle || !probeUntil) return;
  const now = Date.now();
  if (now > probeUntil) {
    probeUntil = 0;
    if (report.bar === "looking") report.bar = "not found (open your profile within 4 minutes of starting Discord)";
    return;
  }
  if (now - lastProbe < PROBE_EVERY_MS) return;
  lastProbe = now;
  try {
    probe(root?.current);
  } catch (e) {
    note(e, "bar probe");
  }
}

// React fiber tags (React 19).
const HOST_COMPONENT = 5;
const HOST_TEXT = 6;

function probe(top: any): void {
  if (!top) return;
  // 1. Find the label texts.
  const found: Record<string, any> = {};
  const stack = [top];
  let seen = 0;
  while (stack.length && seen < MAX_NODES) {
    const f = stack.pop();
    seen++;
    if (f.tag === HOST_TEXT) {
      const text = typeof f.memoizedProps === "string" ? f.memoizedProps.trim() : "";
      if (LABELS.indexOf(text) >= 0 && !found[text]) found[text] = f;
    }
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  const labels = Object.keys(found);
  if (labels.length < 3) return;

  // 2. The bar is the closest view whose separate children hold three or more of the labels.
  let node = found[labels[0]].return;
  while (node) {
    if (node.tag === HOST_COMPONENT && childrenHolding(node, labels.map((l) => found[l])) >= 3) break;
    node = node.return;
  }
  if (!node) return;

  // 3. Remember the component that built it, and a style object to recognise it by.
  const owner = node.return;
  const props = owner && owner.memoizedProps ? owner.memoizedProps : node.memoizedProps;
  const style = pickStyle(props && props.style);
  if (!style) {
    report.bar = "found, but it has no style to recognise it by";
    probeUntil = 0;
    return;
  }
  barType = owner && owner.memoizedProps ? owner.type : null;
  barStyle = style;
  probeUntil = 0;
  report.bar = `found (${labels.join(", ")})`;
  report.barPath = describePath(node);
  emit("bar-found");
}

function childrenHolding(parent: any, targets: any[]): number {
  let n = 0;
  for (let c = parent.child; c; c = c.sibling) {
    if (targets.some((t) => isInside(t, c))) n++;
  }
  return n;
}

function isInside(f: any, ancestor: any): boolean {
  for (let x = f; x; x = x.return) if (x === ancestor) return true;
  return false;
}

/** A plain style object (not an array or number) that can identify the bar. */
function pickStyle(style: any): any {
  if (!style) return null;
  if (Array.isArray(style)) {
    for (const s of style) {
      const p = pickStyle(s);
      if (p) return p;
    }
    return null;
  }
  return typeof style === "object" ? style : null;
}

function styleHas(style: any, target: any): boolean {
  if (style === target) return true;
  if (Array.isArray(style)) {
    for (const s of style) if (styleHas(s, target)) return true;
  }
  return false;
}

function describePath(node: any): string {
  const names: string[] = [];
  for (let x = node, i = 0; x && i < 8; x = x.return, i++) {
    const t = x.type;
    names.push(typeof t === "string" ? t : t?.displayName ?? t?.name ?? String(x.tag));
  }
  return names.join(" < ");
}

// ---- Adding the item ----

function addItem(children: any): any {
  const item = makeItem ? makeItem() : null;
  if (!item) return children;
  if (children == null) return [item];
  return Array.isArray(children) ? children.concat([item]) : [children, item];
}

function wrapJsx(original: any): any {
  if (typeof original !== "function" || original.__bloom) return original;
  const wrapped = function (this: any, type: any, props: any, key: any) {
    if (barStyle !== null && props && props.style && (barType === null || type === barType) && styleHas(props.style, barStyle)) {
      try {
        props = { ...props, children: addItem(props.children) };
        report.barInjected += 1;
      } catch (e) {
        note(e, "bar item");
      }
    }
    return original.apply(this, arguments.length > 2 ? [type, props, key] : [type, props]);
  };
  (wrapped as any).__bloom = true;
  return wrapped;
}

/** Wraps React's JSX functions as soon as their module loads. */
export function watchJsx(): void {
  onModuleLoaded((exp) => {
    if (typeof exp.jsx !== "function" || typeof exp.jsxs !== "function" || exp.createElement) return;
    try {
      exp.jsx = wrapJsx(exp.jsx);
      exp.jsxs = wrapJsx(exp.jsxs);
      if (exp.jsx.__bloom) report.jsxWrapped += 1;
    } catch (e) {
      note(e, "jsx");
    }
  });
}
