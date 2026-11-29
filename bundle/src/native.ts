// Small helpers for reaching Android features through React Native's native modules.
// Works on both React Native setups: the new one (TurboModules) and the old one (the bridge).

declare const globalThis: Record<string, any>;

export function nativeModule(name: string): any | null {
  try {
    const turbo = globalThis.__turboModuleProxy;
    if (typeof turbo === "function") {
      const mod = turbo(name);
      if (mod) return mod;
    }
  } catch {
    // fall through to the old setup
  }
  try {
    const bridge = globalThis.nativeModuleProxy;
    if (bridge && bridge[name]) return bridge[name];
  } catch {
    // not available
  }
  return null;
}

const SHORT = 0;

export function showToast(text: string): boolean {
  try {
    const toast = nativeModule("ToastAndroid");
    if (toast && typeof toast.show === "function") {
      toast.show(text, SHORT);
      return true;
    }
  } catch {
    // ignore: a missing toast must never break Discord
  }
  return false;
}
