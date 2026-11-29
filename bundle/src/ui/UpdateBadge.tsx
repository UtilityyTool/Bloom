// The small update badge on Bloom's icon: a lavender circle with a down arrow, drawn with Views so
// it never depends on a font. Shown at the icon's top-right while an update is waiting.
import { h, rn } from "../react";
import { C } from "../theme";

export function UpdateBadge(props: { size?: number }) {
  const { View } = rn();
  const s = props.size ?? 12;
  const bar = { position: "absolute", width: Math.max(1.5, s * 0.14), borderRadius: 1, backgroundColor: C.onPrimary };
  return (
    <View
      pointerEvents="none"
      accessibilityLabel="Update available"
      style={{ position: "absolute", top: -s * 0.3, right: -s * 0.35, width: s, height: s, borderRadius: s / 2, backgroundColor: C.primary, borderWidth: 1.5, borderColor: C.surface }}
    >
      {/* stem */}
      <View style={[bar, { left: s / 2 - Math.max(1.5, s * 0.14) / 2 - 1.5, top: s * 0.16, height: s * 0.42 }]} />
      {/* arrow head */}
      <View style={[bar, { left: s * 0.25 - 1.5, top: s * 0.34, height: s * 0.3, transform: [{ rotate: "-45deg" }] }]} />
      <View style={[bar, { left: s * 0.5 - 1.5, top: s * 0.34, height: s * 0.3, transform: [{ rotate: "45deg" }] }]} />
    </View>
  );
}
