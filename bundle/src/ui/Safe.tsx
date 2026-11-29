// A tiny safety net around one piece of Bloom's UI. If that piece throws, it draws nothing
// (or a fallback) and the report records which piece failed, instead of the whole button vanishing.
import { react } from "../react";
import { copyText, showToast } from "../native";
import { note, noteStack, report, reportText } from "../report";

let SafeClass: any = null;

export function Safe(props: { name: string; fallback?: any; resetKey?: any; children?: any }): any {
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
        // After startup nobody would see this silently, so say it and copy the details.
        if (report.started) {
          const msg = error instanceof Error ? error.message : String(error);
          const copied = copyText(reportText((globalThis as any).bloom?.version ?? "?"));
          showToast(`Bloom: ${name} failed (${msg.slice(0, 60)}).${copied ? " Report copied." : ""}`);
        }
      }
      componentDidUpdate(prev: any) {
        // A new resetKey (e.g. the next tap on the button) gives the piece another try.
        if ((this.state as any).failed && prev.resetKey !== (this.props as any).resetKey) this.setState({ failed: false });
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
