// Asking Discord's renderer which React it uses.
//
// When React's renderer starts, it announces itself to a standard developer-tools slot
// (__REACT_DEVTOOLS_GLOBAL_HOOK__) if one exists, passing its version and the internals object of
// the React copy it works with. Discord's app has no developer tools in it, so the slot is empty.
// Bloom puts a do-nothing listener there before Discord's script runs and keeps what the renderer
// announces. That pins the exact React copy, even when Discord bundles more than one.
//
// Every callback is a no-op, so this adds no work to Discord's rendering. If anything else wants
// the slot later, it can replace ours (the property stays writable).

declare const globalThis: Record<string, any>;

export type RendererInfo = { version?: string; rendererPackageName?: string; currentDispatcherRef?: any };

export const renderers: RendererInfo[] = [];

const noop = () => {};

let commitListener: ((root: any) => void) | null = null;

/** Called after each screen update with the updated root (see bar.ts). Keep it cheap. */
export function onCommit(fn: (root: any) => void): void {
  commitListener = fn;
}

export function listenForRenderer(): void {
  try {
    if (globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__ !== undefined) return;
    const hook = {
      isDisabled: false,
      supportsFiber: true,
      renderers: new Map(),
      inject(internals: RendererInfo) {
        try {
          renderers.push(internals);
        } catch {
          // ignore
        }
        const id = hook.renderers.size + 1;
        hook.renderers.set(id, internals);
        return id;
      },
      onScheduleFiberRoot: noop,
      onCommitFiberRoot(_id: any, root: any) {
        try {
          if (commitListener) commitListener(root);
        } catch {
          // never let Bloom interfere with Discord's rendering
        }
      },
      onCommitFiberUnmount: noop,
      onPostCommitFiberRoot: noop,
      setStrictMode: noop,
      checkDCE: noop,
      on: noop,
      off: noop,
      emit: noop,
      sub: () => noop,
    };
    Object.defineProperty(globalThis, "__REACT_DEVTOOLS_GLOBAL_HOOK__", {
      value: hook,
      configurable: true,
      writable: true,
      enumerable: false,
    });
  } catch {
    // Without the slot, Bloom falls back to finding React by its shape.
  }
}

/** The renderer that draws Discord's screens (React Native's), if it announced itself. */
export function mainRenderer(): RendererInfo | null {
  return (
    renderers.find((r) => r && /native/i.test(String(r.rendererPackageName ?? ""))) ?? renderers[0] ?? null
  );
}
