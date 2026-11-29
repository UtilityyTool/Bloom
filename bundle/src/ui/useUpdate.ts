import { on } from "../bus";
import { react } from "../react";
import { updates } from "../update";

/** Re-renders when Bloom's update state changes. Returns { available, updating }. */
export function useUpdate(): { available: string; updating: boolean } {
  const R = react();
  const [, setTick] = R.useState(0);
  R.useEffect(() => on("update", () => setTick((n: number) => n + 1)), []);
  return { available: updates.available, updating: updates.updating };
}
