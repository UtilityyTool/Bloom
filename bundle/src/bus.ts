// Tiny message bus between Bloom's pieces (e.g. the profile-bar item asks the layer to open the menu).
type Listener = (...args: any[]) => void;
const listeners: Record<string, Listener[]> = {};

export function on(event: string, fn: Listener): () => void {
  (listeners[event] ||= []).push(fn);
  return () => {
    const list = listeners[event] || [];
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
  };
}

export function emit(event: string, ...args: any[]): void {
  for (const fn of (listeners[event] || []).slice()) {
    try {
      fn(...args);
    } catch {
      // one listener failing never stops the others
    }
  }
}
