// Putting a Bloom item into the profile's bottom bar (Quests · Shop · Nitro · Settings).
//
// Discord's code is minified, so Bloom can't look the bar up by name. Instead:
//  1. Find it by its labels, on request: with the profile screen open, hold the Bloom button.
//     Bloom looks through what's on screen (the latest screen update React's renderer reported,
//     see renderer.ts) for the bar's labels and remembers the view that holds them, recognised by
//     its style object. Searching only on request keeps Discord from stuttering.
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
const MAX_NODES = 1500000;

// What the probe found.
let barType: any = null; // the component Discord uses for the bar's container (React Native's View)
let barStyle: any = null; // a style object that only the bar's container uses
let makeItem: (() => any) | null = null;

// Every screen root React has updated (Discord draws some screens, like your profile, as their own).
const roots = new Set<any>();

export function setBarItem(factory: () => any): void {
  makeItem = factory;
}

/** Called by the renderer hook after every screen update. Only keeps a reference: no work. */
export function onScreenUpdate(root: any): void {
  if (root && !roots.has(root) && roots.size < 32) roots.add(root);
}

export function barFound(): boolean {
  return barStyle !== null;
}

/** Looks for the profile bar on the current screen. Returns a short message for a pop-up. */
export function findBarNow(): string {
  if (roots.size === 0) return "Bloom hasn't seen a screen update yet.";
  try {
    let result = "";
    let searched = 0;
    report.barRoots = roots.size;
    for (const root of roots) {
      result = probe(root.current);
      searched += report.barSearched;
      if (barStyle) break;
    }
    report.barSearched = searched;
    if (barStyle) return "Found the profile bar. Switch to another tab and back to see Bloom in it.";
    return result;
  } catch (e) {
    note(e, "bar search");
    return "Bloom's search for the bar failed.";
  }
}

// React fiber tags (React 19).
const HOST_COMPONENT = 5;
const HOST_TEXT = 6;

function probe(top: any): string {
  if (!top) return "No screen to search.";
  // 1. Find the label texts.
  const found: Record<string, any[]> = {};
  // React keeps two copies of each piece (current and previous) and its "up" links can point
  // into the old copy, so Bloom records each piece's parent itself while walking down.
  const parentOf = new Map<any, any>();
  const stack = [top];
  const texts: string[] = [];
  let seen = 0;
  while (stack.length && seen < MAX_NODES) {
    const f = stack.pop();
    seen++;
    for (let c = f.child; c; c = c.sibling) parentOf.set(c, f);
    if (f.tag === HOST_TEXT) {
      const text = typeof f.memoizedProps === "string" ? f.memoizedProps.trim() : "";
      const label = LABELS.find((l) => l.toLowerCase() === text.toLowerCase());
      if (label) (found[label] ||= []).push(f);
      if (text && text.length <= 24 && texts.length < 40 && texts.indexOf(text) < 0) texts.push(text);
    }
    for (let c = f.child; c; c = c.sibling) stack.push(c);
  }
  report.barSearched = seen;
  report.barTexts = texts.slice(-20);
  const labels = Object.keys(found);
  if (labels.length < 3) {
    report.bar = `not on this screen (found ${labels.join(", ") || "none"} of the labels)`;
    report.barCopies = labels.map((l) => `${l}×${found[l].length}`).join(" ");
    return `Couldn't find the profile bar here (saw ${seen} pieces). Open your profile and try again.`;
  }

  // 2. The bar's items are the closest piece whose separate children hold three or more different
  //    labels. That piece can be one of Discord's own components (a list, a wrapper) rather than a
  //    view, so any kind counts; the bar itself is then the closest view at or above it.
  //    Discord keeps other screens loaded too, so every copy of every label is considered.
  let group: any = null;
  const up = (x: any) => parentOf.get(x);
  for (const start of labels.flatMap((l) => found[l])) {
    for (let a = up(start); a; a = up(a)) {
      if (labelsInSeparateChildren(a, found, up) >= 3) {
        if (!group || depthOf(a, up) > depthOf(group, up)) group = a;
        break;
      }
    }
  }
  report.barCopies = labels.map((l) => `${l}×${found[l].length}`).join(" ");
  let node: any = group;
  while (node && node.tag !== HOST_COMPONENT) node = up(node);
  if (!node) {
    report.bar = group ? "labels grouped, but no view holds them" : "labels found, but not in one bar";
    report.barPath = describePath(found[labels[0]][0], up, 16);
    return "Found the labels, but not together in one bar.";
  }

  // 3. Remember the component that built it, and a style object to recognise it by.
  const owner = up(node);
  const props = owner && owner.memoizedProps ? owner.memoizedProps : node.memoizedProps;
  const style = pickStyle(props && props.style);
  if (!style) {
    report.bar = "found, but it has no style to recognise it by";
    return "Found the bar, but Bloom can't recognise it again yet.";
  }
  barType = owner && owner.memoizedProps ? owner.type : null;
  barStyle = style;
  report.bar = `found (${labels.join(", ")})`;
  report.barPath = describePath(group, up, 10);
  emit("bar-found");
  return "found";
}

/** How many different labels sit in different children of `parent`. */
function labelsInSeparateChildren(parent: any, found: Record<string, any[]>, up: (x: any) => any): number {
  const used = new Set<string>();
  for (let c = parent.child; c; c = c.sibling) {
    for (const label of Object.keys(found)) {
      if (used.has(label)) continue;
      if (found[label].some((t) => isInside(t, c, up))) {
        used.add(label);
        break;
      }
    }
  }
  return used.size;
}

function depthOf(f: any, up: (x: any) => any): number {
  let d = 0;
  for (let x = f; x; x = up(x)) d++;
  return d;
}

function isInside(f: any, ancestor: any, up: (x: any) => any): boolean {
  for (let x = f; x; x = up(x)) if (x === ancestor) return true;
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

/** The pieces from `node` upwards, e.g. "RCTText(6) < Text(11) < …", with each piece's kind. */
function describePath(node: any, up: (x: any) => any, max: number): string {
  const names: string[] = [];
  for (let x = node, i = 0; x && i < max; x = up(x), i++) {
    const t = x.type;
    const name = typeof t === "string" ? t : t?.displayName ?? t?.name ?? t?.render?.name ?? "";
    let kids = 0;
    for (let c = x.child; c; c = c.sibling) kids++;
    names.push(`${name || "?"}(${x.tag}${kids > 1 ? "," + kids + " kids" : ""})`);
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
