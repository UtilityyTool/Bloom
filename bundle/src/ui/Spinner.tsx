// The small wavy circle from the design, spinning on the native thread.
import { SPINNER } from "../assets";
import { h, react, rn } from "../react";

export function Spinner(props: { size?: number }) {
  const R = react();
  const { Animated, Easing } = rn();
  const size = props.size ?? 24;
  const spin = R.useRef(new Animated.Value(0)).current;

  R.useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.Image
      source={{ uri: SPINNER.uri }}
      accessibilityLabel="Loading"
      style={{ width: size, height: size, transform: [{ rotate }] }}
    />
  );
}
