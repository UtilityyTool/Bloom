// The Bloom item inside the profile's bottom bar: the bud with "Bloom" under it, like its
// neighbours. Tap opens the menu; hold copies the Bloom report.
import { BUD } from "../assets";
import { emit } from "../bus";
import { copyText, showToast } from "../native";
import { h, react, rn } from "../react";
import { report, reportText } from "../report";
import { barLook } from "../bar";
import { Safe } from "./Safe";

export function BarItem() {
  const R = react();
  const { View, Text, Image } = rn();
  const timer = R.useRef(null as any);
  const held = R.useRef(false);

  R.useEffect(() => {
    report.barItems += 1;
    emit("bar-item", 1);
    return () => {
      report.barItems -= 1;
      emit("bar-item", -1);
    };
  }, []);

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel="Bloom"
      accessibilityHint="Opens the Bloom menu"
      onStartShouldSetResponder={() => {
        held.current = false;
        timer.current = setTimeout(() => {
          held.current = true;
          const copied = copyText(reportText((globalThis as any).bloom?.version ?? "?"));
          showToast(copied ? "Bloom report copied. Paste it to Claude." : "Bloom couldn't copy the report.");
        }, 600);
        return true;
      }}
      onResponderTerminationRequest={() => false}
      onResponderRelease={() => {
        clearTimeout(timer.current);
        if (!held.current) emit("open", "menu");
      }}
      onResponderTerminate={() => clearTimeout(timer.current)}
      style={barLook.item ?? { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 6 }}
    >
      <Image source={{ uri: BUD.uri }} style={{ width: barLook.icon, height: barLook.icon, marginBottom: 4 }} />
      <Text numberOfLines={1} style={barLook.label ?? { color: "#FFFFFF", fontSize: 14, fontWeight: "600" }}>
        Bloom
      </Text>
    </View>
  );
}

/** The element Bloom adds to the bar, wrapped in its own safety net. */
export function barItemElement(): any {
  return h(Safe, { name: "bar item", key: "bloom-bar-item" }, h(BarItem, null));
}
