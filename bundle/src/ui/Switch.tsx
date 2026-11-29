// Material 3 switch, 52 × 32. The thumb grows and slides on the native thread, so it stays smooth
// even while Discord is busy.
import { sheetGesture } from "./gesture";
import { h, react, rn } from "../react";
import { standard, useTween } from "./tween";
import { C } from "../theme";

export function Switch(props: { on: boolean; onToggle: () => void; label: string }) {
  const R = react();
  const { View } = rn();
  // The thumb is a 24px circle that slides (translateX) and grows (scale) between off and on.
  const thumb = useTween(props.on ? 1 : 0, (v) => ({
    transform: [{ translateX: 2 + 20 * v }, { scale: 16 / 24 + (8 / 24) * v }],
  }));
  const first = R.useRef(true);
  R.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    thumb.to(props.on ? 1 : 0, 250, standard);
  }, [props.on]);

  return (
    <View
      accessible
      accessibilityRole="switch"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: props.on }}
      onStartShouldSetResponder={() => true}
      onResponderRelease={() => {
        if (!sheetGesture.dragging) props.onToggle();
      }}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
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
      <View
        ref={thumb.ref}
        style={[
          { position: "absolute", left: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: props.on ? C.onPrimary : C.outline },
          thumb.style,
        ]}
      />
    </View>
  );
}
