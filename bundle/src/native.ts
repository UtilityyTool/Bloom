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

/** Puts text on the clipboard. Tries React Native's built-in clipboard, then the common community one. */
export function copyText(text: string): boolean {
  for (const name of ["Clipboard", "RNCClipboard"]) {
    try {
      const clip = nativeModule(name);
      if (clip && typeof clip.setString === "function") {
        clip.setString(text);
        return true;
      }
    } catch {
      // try the next one
    }
  }
  return false;
}

/** What the loader inside Discord's app can do (set by loaders from 0.4.0 on). */
export function loaderCan(cmd: string): boolean {
  const cmds = (globalThis as any).__bloomEnv?.commands;
  return Array.isArray(cmds) && cmds.indexOf(cmd) >= 0;
}

/**
 * Sends a command to Bloom's loader. It travels as an invisible toast message that the loader
 * catches and never shows. Returns false if this loader doesn't know the command.
 */
export function loaderCommand(cmd: string, needs: string = cmd.split(/[:-]/)[0]): boolean {
  if (!loaderCan(needs)) return false;
  try {
    nativeModule("ToastAndroid")?.show("\u0001bloom:" + cmd, 0);
    return true;
  } catch {
    return false;
  }
}
