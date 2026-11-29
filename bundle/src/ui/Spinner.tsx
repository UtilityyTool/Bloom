// The small wavy circle from the design, spinning on the native thread.
import { SPINNER } from "../assets";
import { h, react, rn } from "../react";
import { useAnimValue } from "./anim";

export function Spinner(props: { size?: number }) {
  const R = react();
  const { Animated, Easing } = rn();
  const size = props.size ?? 24;
  const spin = useAnimValue(0);

  R.useEffect(() => {
    if (!spin) return;
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const rotate = spin ? spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) : "0deg";
  return (
    <Animated.Image
      source={{ uri: SPINNER.uri }}
      accessibilityLabel="Loading"
      style={{ width: size, height: size, transform: [{ rotate }] }}
    />
  );
}
