// Knowing when Discord has started.
//
// Discord's script uses Metro, React Native's module system. Metro's setup code assigns a
// global function called `__r` and later calls `__r(...)` to start the app. We put a light
// watcher on that global: when Discord assigns it, we keep the real function and hand back a
// wrapper that behaves exactly the same. After the first call returns, timers exist, so we
// can safely schedule our own work.

declare const globalThis: Record<string, any>;

type Callback = () => void;

const DELAY_MS = 2500;

export function onDiscordStarted(callback: Callback): void {
  let fired = false;

  const fire = () => {
    if (fired) return;
    fired = true;
    try {
      const later = globalThis.setTimeout;
      if (typeof later === "function") later(safe(callback), DELAY_MS);
      else safe(callback)();
    } catch {
      // never let this escape into Discord's startup
    }
  };

  let real: any = undefined;
  let wrapped: any = undefined;

  try {
    Object.defineProperty(globalThis, "__r", {
      configurable: true,
      enumerable: false,
      get() {
        return wrapped ?? real;
      },
      set(fn: any) {
        real = fn;
        wrapped = typeof fn === "function" ? wrap(fn, fire) : fn;
      },
    });
  } catch {
    // If we can't watch, try again later in the simplest way: do nothing and stay invisible.
  }
}

function wrap(fn: (...args: any[]) => any, after: () => void): any {
  try {
    return new Proxy(fn, {
      apply(target, thisArg, args) {
        const result = Reflect.apply(target, thisArg, args);
        after();
        return result;
      },
    });
  } catch {
    // No Proxy support: use the real function untouched.
    return fn;
  }
}

function safe(callback: Callback): Callback {
  return () => {
    try {
      callback();
    } catch {
      // a Bloom bug must not take Discord down
    }
  };
}
