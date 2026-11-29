// Material 3 switch, 52 × 32. The thumb grows and slides on the native thread, so it stays smooth
// even while Discord is busy.
import { h, react, rn } from "../react";
import { C, SPRING } from "../theme";
import { useAnimValue } from "./anim";

export function Switch(props: { on: boolean; onToggle: () => void; label: string }) {
  const R = react();
  const { Pressable, Animated } = rn();
  const anim = useAnimValue(props.on ? 1 : 0);

  R.useEffect(() => {
    if (anim) Animated.spring(anim, { toValue: props.on ? 1 : 0, useNativeDriver: true, ...SPRING }).start();
  }, [props.on]);

  // Without an animated value the thumb just jumps to its spot.
  const translateX = anim ? anim.interpolate({ inputRange: [0, 1], outputRange: [2, 22] }) : props.on ? 22 : 2;
  const scale = anim ? anim.interpolate({ inputRange: [0, 1], outputRange: [16 / 24, 1] }) : props.on ? 1 : 16 / 24;

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: props.on }}
      onPress={props.onToggle}
      hitSlop={8}
      style={{
        width: 52,
        height: 32,
        borderRadius: 16,
        borderWidth: 2,
        borderColor: props.on ? C.primary : C.outline,
        backgroundColor: props.on ? C.primary : C.surfaceVariant,
        justifyContent: "center",
      }}
    >
      <Animated.View
        style={{
          position: "absolute",
          left: 0,
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: props.on ? C.onPrimary : C.outline,
          transform: [{ translateX }, { scale }],
        }}
      />
    </Pressable>
  );
}
