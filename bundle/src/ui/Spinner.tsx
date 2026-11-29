// The small wavy circle from the design, spinning on the native thread.
import { SPINNER } from "../assets";
import { h, rn } from "../react";

export function Spinner(props: { size?: number }) {
  const { Image } = rn();
  const size = props.size ?? 24;
  // Still for now; spins again once Bloom draws motion with Reanimated.
  return <Image source={{ uri: SPINNER.uri }} accessibilityLabel="Loading" style={{ width: size, height: size }} />;
}
