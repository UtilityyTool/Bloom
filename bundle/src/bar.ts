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
import { BUD } from "./assets";
import { UpdateBadge } from "./ui/UpdateBadge";
import { useUpdate } from "./ui/useUpdate";
import { copyText, showToast } from "./native";
import { react, rn } from "./react";
import { note, report, reportText } from "./report";

declare const globalThis: Record<string, any>;

const LABELS = ["Quests", "Shop", "Nitro", "Settings"];
const MAX_NODES = 1500000;

// What the probe found.
let barType: any = null; // the component Discord uses for the bar's container (React Native's View)
let barStyle: any = null; // a style object that only the bar's container uses
let groupType: any = null; // when the bar's items sit in a context provider: that context
let makeItem: ((clone?: any) => any) | null = null;

/** How the bar's own items look, copied so the Bloom item matches them. */
export const barLook: { item: any; label: any; icon: number } = { item: null, label: null, icon: 24 };

// Every screen root React has updated (Discord draws some screens, like your profile, as their own).
const roots = new Set<any>();

export function setBarItem(factory: (clone?: any) => any): void {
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
const CONTEXT_PROVIDER = 10;

/** Merges a React Native style (object, array, nested arrays) into one plain object. */
function flatten(style: any, into: any = {}): any {
  if (!style) return into;
  if (Array.isArray(style)) {
    for (const s of style) flatten(s, into);
  } else if (typeof style === "object") {
    Object.assign(into, style);
  }
  return into;
}

function copyLook(group: any, labelText: any, up: (x: any) => any): void {
  try {
    // The first item's outermost view.
    let host: any = null;
    const stack = [group.child];
    while (stack.length && !host) {
      const f = stack.pop();
      if (!f) continue;
      if (f.tag === HOST_COMPONENT) host = f;
      else for (let c = f.child; c; c = c.sibling) stack.push(c);
    }
    if (host) {
      const item = flatten(host.memoizedProps && host.memoizedProps.style);
      delete item.position; // never copy absolute placement
      barLook.item = item;
      // The icon: the first square box inside that item.
      const s2 = [host];
      let seen = 0;
      while (s2.length && seen++ < 400) {
        const f = s2.pop();
        const st = f.tag === HOST_COMPONENT ? flatten(f.memoizedProps && f.memoizedProps.style) : null;
        if (st && typeof st.width === "number" && st.width === st.height && st.width >= 12 && st.width <= 64) {
          barLook.icon = st.width;
          break;
        }
        for (let c = f.child; c; c = c.sibling) s2.push(c);
      }
    }
    const textHost = up(labelText);
    if (textHost && textHost.memoizedProps) barLook.label = flatten(textHost.memoizedProps.style);
    report.barLook = JSON.stringify(barLook).slice(0, 600);
  } catch (e) {
    note(e, "bar look");
  }
}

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

  // 3. Copy how the bar's own items look: the first item's box, the label's text style and the
  //    icon size, so the Bloom item matches its neighbours instead of guessing.
  copyLook(group, found[labels[0]][0], up);

  // 4. If the items sit inside a context provider (React 19 tag 10), add Bloom's item right next to
  //    them, inside it, so it's laid out exactly like the others.
  if (group.tag === CONTEXT_PROVIDER && group.type) {
    groupType = group.type;
    barStyle = "inside";
    report.bar = `found (${labels.join(", ")}), inside`;
    report.barPath = describePath(group, up, 10);
    emit("bar-found");
    return "found";
  }

  // 5. Otherwise remember the component that built the bar's view, and a style object to recognise it by.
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

// ---- Borrowing one of the bar's own buttons ----
//
// The nicest Bloom item is one of Discord's own bar buttons (same press-down animation, sizes and
// feel) with Bloom's label, icon and actions. Bloom takes one of the neighbours (Shop if it can,
// since it has no red dot), keeps every prop it doesn't understand, and swaps only:
//  - text props that equal the neighbour's label  → "Bloom"
//  - press props (onPress / onLongPress)          → open the menu / copy the report
//  - icon props (name contains "icon")            → Bloom's bud
//  - badge-like props (badge, dot, count, …)      → off
// If the neighbour doesn't carry its label as a plain text prop, Bloom can't relabel it, so it
// uses its own item instead. Either way the choice and the neighbour's prop names go in the report.

const PREFERRED = ["Shop", "Settings", "Nitro", "Quests"];

function BudIcon(props: any): any {
  const R = react();
  const { Image, View } = rn();
  const size = (props && typeof props.size === "number" && props.size) || barLook.icon;
  const { available } = useUpdate();
  return R.createElement(
    View,
    { style: { width: size, height: size } },
    R.createElement(Image, { source: { uri: BUD.uri }, style: { width: size, height: size } }),
    available ? R.createElement(UpdateBadge, { size: Math.round(size * 0.5) }) : null,
  );
}

function labelOf(el: any): string | null {
  const p = el && el.props;
  if (!p) return null;
  for (const k in p) if (typeof p[k] === "string" && LABELS.indexOf(p[k]) >= 0) return p[k];
  return null;
}

function cloneNeighbour(children: any): any {
  const list = Array.isArray(children) ? children.flat ? children.flat(3) : children : [children];
  const els = list.filter((c: any) => c && typeof c === "object" && c.props);
  if (report.barItemProps === "" && els[0]) report.barItemProps = Object.keys(els[0].props).join(", ");
  let template: any = null;
  for (const want of PREFERRED) {
    template = els.find((e: any) => labelOf(e) === want);
    if (template) break;
  }
  if (!template) {
    report.barBorrow = "own item (neighbours don't carry their label as text)";
    return null;
  }
  const label = labelOf(template);
  const p = template.props;
  const next: any = {};
  let pressed = false;
  for (const k in p) {
    const v = p[k];
    if (k === "children") continue;
    if (typeof v === "string" && v === label) next[k] = "Bloom";
    else if (/^on(Press|Click)$/.test(k)) {
      next[k] = () => emit("open", "menu");
      pressed = true;
    } else if (/^onLongPress$/.test(k)) next[k] = copyReport;
    else if (/icon/i.test(k)) next[k] = typeof v === "function" || (v && v.$$typeof && !v.props) ? BudIcon : react().createElement(BudIcon, null);
    else if (/badge|dot|count|unread|notif|new|indicator/i.test(k)) next[k] = typeof v === "number" ? 0 : typeof v === "boolean" ? false : undefined;
  }
  if (!pressed) {
    report.barBorrow = `own item (${label} has no press prop)`;
    return null;
  }
  if (!("onLongPress" in p)) next.onLongPress = copyReport;
  report.barBorrow = `borrowed ${label}`;
  return react().cloneElement(template, { ...next, key: "bloom-bar-borrowed" });
}

function copyReport(): void {
  const copied = copyText(reportText((globalThis as any).bloom?.version ?? "?"));
  showToast(copied ? "Bloom report copied. Paste it to Claude." : "Bloom couldn't copy the report.");
}

function addItem(children: any): any {
  let clone: any = null;
  if (groupType !== null) {
    try {
      clone = cloneNeighbour(children);
    } catch (e) {
      note(e, "bar borrow");
    }
  }
  const item = makeItem ? makeItem(clone) : null;
  if (!item) return children;
  if (children == null) return [item];
  return Array.isArray(children) ? children.concat([item]) : [children, item];
}

/**
 * The bar's buttons each get an icon component, an accessibility label and a press handler. When
 * Discord builds a group of children where three or more look like that and carry the bar's labels,
 * that group is the bar. This is a few property checks, and stops for good once the bar is known.
 */
function spotGroup(type: any, children: any[]): void {
  let hits = 0;
  for (const c of children) {
    const p = c && c.props;
    if (p && p.IconComponent && typeof p.onPress === "function" && LABELS.indexOf(p.accessibilityLabel) >= 0) hits++;
  }
  if (hits < 3) return;
  groupType = type;
  barStyle = "inside";
  report.bar = "found by itself";
  emit("bar-found");
}

function wrapJsx(original: any): any {
  if (typeof original !== "function" || original.__bloom) return original;
  const wrapped = function (this: any, type: any, props: any, key: any) {
    // Spot the bar by itself the first time Discord builds it, so nobody has to hold anything.
    if (groupType === null && props && Array.isArray(props.children) && props.children.length >= 3 && props.children.length <= 8) {
      try {
        spotGroup(type, props.children);
      } catch (e) {
        note(e, "bar spot");
      }
    }
    if (
      barStyle !== null &&
      props &&
      (groupType !== null
        ? type === groupType && props.children != null
        : props.style && (barType === null || type === barType) && styleHas(props.style, barStyle))
    ) {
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
