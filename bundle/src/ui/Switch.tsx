// Material 3 switch, 52 × 32. The thumb grows and slides on the native thread, so it stays smooth
// even while Discord is busy.
import { motion } from "../motion";
import { h, rn } from "../react";
import { C } from "../theme";

export function Switch(props: { on: boolean; onToggle: () => void; label: string }) {
  const { View } = rn();
  // The thumb glides with Reanimated's layout transition when available (UI thread); otherwise it jumps.
  const M = motion();
  const Thumb = M && M.glide ? M.View : View;
  return (
    <View
      accessible
      accessibilityRole="switch"
      accessibilityLabel={props.label}
      accessibilityState={{ checked: props.on }}
      onStartShouldSetResponder={() => true}
      onResponderRelease={props.onToggle}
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
      <Thumb
        layout={M && M.glide ? M.glide : undefined}
        style={{
          position: "absolute",
          left: props.on ? 22 : 6,
          width: props.on ? 24 : 16,
          height: props.on ? 24 : 16,
          borderRadius: 12,
          backgroundColor: props.on ? C.onPrimary : C.outline,
        }}
      />
    </View>
  );
}
