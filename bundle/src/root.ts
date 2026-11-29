// Adding Bloom's layer on top of Discord's app.
//
// React Native apps register their root screen with AppRegistry.registerComponent. As soon as the
// AppRegistry module finishes loading (before Discord uses it), we wrap registerComponent so the
// root Discord registers is drawn together with Bloom's layer. Bloom's layer sits inside an error
// boundary: if Bloom's UI ever throws, Bloom disappears and Discord keeps running.

import { onModuleLoaded } from "./metro";
import { note, noteStack, report } from "./report";
import { react } from "./react";

let layer: (() => any) | null = null;
let patched = false;

/** The component to draw on top of Discord. */
export function setBloomLayer(component: () => any): void {
  layer = component;
}

export function wrapDiscordRoot(): void {
  onModuleLoaded((exp) => {
    if (patched) return;
    const registry = findRegistry(exp);
    if (!registry) return;
    patched = true;
    const original = registry.registerComponent;
    registry.registerComponent = function (appKey: string, provider: () => any, ...rest: any[]) {
      try {
        const key = String(appKey);
        if (report.appKeys.length < 12) report.appKeys.push(key);
        report.rootWrapped = true;
        report.appKey = report.appKey || key;
        const wrappedProvider = () => withBloom(provider(), key);
        return original.call(this, appKey, wrappedProvider, ...rest);
      } catch (e) {
        note(e, "registerComponent");
        return original.call(this, appKey, provider, ...rest);
      }
    };
  });
}

function findRegistry(exp: any): any | null {
  const candidates = [exp, safeGet(exp, "AppRegistry"), safeGet(exp, "default")];
  for (const c of candidates) {
    if (
      c &&
      typeof c.registerComponent === "function" &&
      typeof c.runApplication === "function" &&
      typeof c.getAppKeys === "function"
    ) {
      return c;
    }
  }
  return null;
}

function safeGet(obj: any, key: string): any {
  try {
    const d = Object.getOwnPropertyDescriptor(obj, key);
    return d && "value" in d ? d.value : undefined;
  } catch {
    return undefined;
  }
}

const cache = new WeakMap<any, any>();

function withBloom(DiscordRoot: any, key: string): any {
  if (!DiscordRoot) return DiscordRoot;
  const hit = cache.get(DiscordRoot);
  if (hit) return hit;
  function BloomRoot(props: any) {
    const R = react();
    const discord = R.createElement(DiscordRoot, props);
    try {
      if (report.renderedKeys.indexOf(key) < 0 && report.renderedKeys.length < 12) report.renderedKeys.push(key);
      if (!layer) return discord;
      const Boundary = boundary();
      return R.createElement(R.Fragment, null, discord, R.createElement(Boundary, null, R.createElement(layer)));
    } catch (e) {
      // Anything odd here: draw Discord exactly as it would be without Bloom.
      note(e, "root");
      return discord;
    }
  }
  (BloomRoot as any).displayName = "BloomRoot";
  cache.set(DiscordRoot, BloomRoot);
  return BloomRoot;
}

let Boundary: any = null;

function boundary(): any {
  if (Boundary) return Boundary;
  const R = react();
  class BloomBoundary extends R.Component {
    state = { failed: false };
    static getDerivedStateFromError() {
      return { failed: true };
    }
    componentDidCatch(error: unknown, info: any) {
      note(error, "Bloom UI");
      noteStack(info);
    }
    render() {
      return (this.state as any).failed ? null : (this.props as any).children;
    }
  }
  Boundary = BloomBoundary;
  return Boundary;
}
