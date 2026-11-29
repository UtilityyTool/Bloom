// Watching Discord's module system (Metro) as it starts.
//
// Discord's script begins with Metro's setup code, which assigns two globals:
//   __d(factory, id, deps)  registers a module
//   __r(id)                 runs a module (the app starts with __r(entry))
// We put light watchers on both before Discord's script runs:
//   - every module factory is wrapped so we see its exports right after it runs,
//     without forcing any module to load early (that could break Discord);
//   - the first __r call returning tells us Discord has started.

import { note, report } from "./report";

declare const globalThis: Record<string, any>;

type ModuleRecord = { exports: any };
type Watcher = (exports: any) => void;

const seen: ModuleRecord[] = [];
const watchers: Watcher[] = [];
const startCallbacks: Array<() => void> = [];
let started = false;

/** Call `watcher` with the exports of every module as soon as it finishes loading. */
export function onModuleLoaded(watcher: Watcher): void {
  watchers.push(watcher);
}

/** Run `callback` once Discord's app has started (timers exist by then). */
export function onDiscordStarted(callback: () => void): void {
  if (started) callback();
  else startCallbacks.push(callback);
}

/**
 * Finds already-loaded exports that match `test`. Checks the module and its `default` export.
 * Newest first by default; `oldestFirst` is for core libraries, which load before anything copies them.
 */
export function findExports(test: (exports: any) => boolean, oldestFirst = false): any | null {
  for (let n = 0; n < seen.length; n++) {
    const i = oldestFirst ? n : seen.length - 1 - n;
    const exp = seen[i].exports;
    if (exp == null) continue;
    try {
      if (test(exp)) return exp;
      const def = hasOwn(exp, "default") ? exp.default : undefined;
      if (def != null && test(def)) return def;
    } catch {
      // a module with odd exports: skip it
    }
  }
  return null;
}

/** How many loaded modules match `test` (for the Bloom report). */
export function countExports(test: (exports: any) => boolean): number {
  let n = 0;
  for (const m of seen) {
    const exp = m.exports;
    if (exp == null) continue;
    try {
      if (test(exp) || (hasOwn(exp, "default") && exp.default != null && test(exp.default))) n++;
    } catch {
      // skip
    }
  }
  return n;
}

/** True if `obj` has `key`, without running a getter. */
export function hasOwn(obj: any, key: string): boolean {
  try {
    return obj != null && Object.prototype.hasOwnProperty.call(obj, key);
  } catch {
    return false;
  }
}

function moduleLoaded(module: ModuleRecord): void {
  seen.push(module);
  report.modulesSeen = seen.length;
  const exp = module.exports;
  if (exp == null || (typeof exp !== "object" && typeof exp !== "function")) return;
  for (let i = 0; i < watchers.length; i++) {
    try {
      watchers[i](exp);
    } catch (e) {
      note(e, "watcher");
    }
  }
}

function wrapFactory(factory: any): any {
  if (typeof factory !== "function") return factory;
  return function bloomFactory(this: any) {
    // Metro passes the module object as the 5th argument.
    const result = factory.apply(this, arguments as any);
    try {
      const module = arguments[4];
      if (module && typeof module === "object") moduleLoaded(module);
    } catch (e) {
      note(e, "module");
    }
    return result;
  };
}

function markStarted(): void {
  if (started) return;
  started = true;
  const later = globalThis.setTimeout;
  const run = () => {
    for (const cb of startCallbacks.splice(0)) {
      try {
        cb();
      } catch (e) {
        note(e, "start");
      }
    }
  };
  if (typeof later === "function") later(run, 0);
  else run();
}

/** Installs the watchers. Must run before Discord's script, which is exactly when the loader runs us. */
export function watchMetro(): void {
  let realDefine: any;
  let wrappedDefine: any;
  let realRequire: any;
  let wrappedRequire: any;

  try {
    Object.defineProperty(globalThis, "__d", {
      configurable: true,
      enumerable: false,
      get() {
        return wrappedDefine ?? realDefine;
      },
      set(fn: any) {
        realDefine = fn;
        wrappedDefine =
          typeof fn === "function"
            ? function (this: any, factory: any) {
                const args = Array.prototype.slice.call(arguments);
                args[0] = wrapFactory(factory);
                return fn.apply(this, args);
              }
            : fn;
      },
    });
  } catch (e) {
    note(e, "watch __d");
  }

  try {
    Object.defineProperty(globalThis, "__r", {
      configurable: true,
      enumerable: false,
      get() {
        return wrappedRequire ?? realRequire;
      },
      set(fn: any) {
        realRequire = fn;
        wrappedRequire = typeof fn === "function" ? afterFirstCall(fn, markStarted) : fn;
      },
    });
  } catch (e) {
    note(e, "watch __r");
  }
}

function afterFirstCall(fn: (...args: any[]) => any, after: () => void): any {
  try {
    // A Proxy keeps every property Metro puts on __r (importDefault, importAll...) working.
    return new Proxy(fn, {
      apply(target, thisArg, args) {
        const result = Reflect.apply(target, thisArg, args);
        after();
        return result;
      },
    });
  } catch {
    return fn;
  }
}
