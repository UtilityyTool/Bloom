// A real memory number for the status pill.
// For now this is the JavaScript engine's heap (Hermes), which Bloom can read without help.
// Step 3 adds the whole app's memory from the loader.

declare const globalThis: Record<string, any>;

export function jsHeapMB(): number | null {
  try {
    const stats = globalThis.HermesInternal?.getInstrumentedStats?.();
    const bytes = stats?.js_heapSize ?? stats?.js_allocatedBytes;
    if (typeof bytes === "number" && bytes > 0) return Math.round(bytes / (1024 * 1024));
  } catch {
    // not on Hermes
  }
  return null;
}
