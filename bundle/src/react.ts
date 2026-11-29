// Discord's own copy of React and React Native. Bloom draws with these, so its UI is native
// React Native, not a web view. Found lazily the first time they're needed.

import { findExports, hasOwn } from "./metro";
import { report } from "./report";

let React: any = null;
let RN: any = null;

export function react(): any {
  if (React) return React;
  React = findExports(
    (e) =>
      typeof e.createElement === "function" &&
      typeof e.useState === "function" &&
      typeof e.useEffect === "function" &&
      typeof e.Component === "function",
  );
  report.react = !!React;
  if (!React) throw new Error("React not found");
  return React;
}

export function rn(): any {
  if (RN) return RN;
  // React Native's index uses getters, so check names without running them.
  RN = findExports((e) => hasOwn(e, "View") && hasOwn(e, "Text") && hasOwn(e, "StyleSheet") && hasOwn(e, "Animated"));
  report.reactNative = !!RN;
  if (!RN) throw new Error("React Native not found");
  return RN;
}

// JSX support: <View /> turns into h(View, ...). Frag stands in for React.Fragment.
export const Frag = { bloomFragment: true };

export function h(type: any, props: any, ...children: any[]): any {
  const R = react();
  return R.createElement(type === Frag ? R.Fragment : type, props, ...children);
}
