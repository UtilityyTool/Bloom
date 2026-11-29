// The small wavy circle from the design, spinning on the native thread.
import { SPINNER } from "../assets";
import { motion } from "../motion";
import { h, rn } from "../react";
import { Safe } from "./Safe";

const SPIN = {
  animationName: { from: { transform: [{ rotate: "0deg" }] }, to: { transform: [{ rotate: "360deg" }] } },
  animationDuration: "1100ms",
  animationIterationCount: "infinite",
  animationTimingFunction: "linear",
};

export function Spinner(props: { size?: number }) {
  const { Image } = rn();
  const M = motion();
  const size = props.size ?? 24;
  const still = <Image source={{ uri: SPINNER.uri }} accessibilityLabel="Loading" style={{ width: size, height: size }} />;
  if (!M) return still;
  // Spins with Reanimated's CSS-style animation where supported; otherwise it simply stays still.
  return (
    <Safe name="spinner" fallback={still}>
      <M.Image source={{ uri: SPINNER.uri }} accessibilityLabel="Loading" style={[{ width: size, height: size }, SPIN]} />
    </Safe>
  );
}
