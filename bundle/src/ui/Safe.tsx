// A tiny safety net around one piece of Bloom's UI. If that piece throws, it draws nothing
// (or a fallback) and the report records which piece failed, instead of the whole button vanishing.
import { react } from "../react";
import { note, noteStack, report } from "../report";

let SafeClass: any = null;

export function Safe(props: { name: string; fallback?: any; children?: any }): any {
  const R = react();
  if (!SafeClass) {
    class BloomSafe extends R.Component {
      state = { failed: false };
      static getDerivedStateFromError() {
        return { failed: true };
      }
      componentDidCatch(error: unknown, info: any) {
        const name = (this.props as any).name;
        if (report.failedPieces.indexOf(name) < 0) report.failedPieces.push(name);
        note(error, name);
        noteStack(info);
      }
      render() {
        const p = this.props as any;
        return (this.state as any).failed ? p.fallback ?? null : p.children;
      }
    }
    SafeClass = BloomSafe;
  }
  return R.createElement(SafeClass, props, props.children);
}
