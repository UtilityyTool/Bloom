// The small wavy circle from the design, spinning on the native thread.
import { SPINNER } from "../assets";
import { h, react, rn } from "../react";
import { useTween } from "./tween";

export function Spinner(props: { size?: number }) {
  const R = react();
  const { Image } = rn();
  const size = props.size ?? 24;
  const spin = useTween(0, (v) => ({ transform: [{ rotate: `${Math.round(v * 360)}deg` }] }));
  R.useEffect(() => spin.loop(1100), []);
  return (
    <Image ref={spin.ref} source={{ uri: SPINNER.uri }} accessibilityLabel="Loading" style={[{ width: size, height: size }, spin.style]} />
  );
}
