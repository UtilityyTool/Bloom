// The Bloom item inside the profile's bottom bar: the bud with "Bloom" under it, like its
// neighbours. Tap opens the menu; hold copies the Bloom report.
import { BUD } from "../assets";
import { emit } from "../bus";
import { copyText, showToast } from "../native";
import { h, react, rn } from "../react";
import { report, reportText } from "../report";
import { barLook } from "../bar";
import { Safe } from "./Safe";
import { standard, useTween } from "./tween";
import { UpdateBadge } from "./UpdateBadge";
import { useUpdate } from "./useUpdate";

export function BarItem() {
  const R = react();
  const { View, Text, Image } = rn();
  const timer = R.useRef(null as any);
  const held = R.useRef(false);
  // Press-down: shrink a little while held, spring back on release.
  const press = useTween(1, (v: number) => ({ transform: [{ scale: v }], opacity: 0.6 + 0.4 * ((v - 0.9) / 0.1) }));
  useCounted();
  const upd = useUpdate();

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel="Bloom"
      accessibilityHint="Opens the Bloom menu"
      onStartShouldSetResponder={() => {
        held.current = false;
        press.to(0.9, 90, standard);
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
        press.to(1, 160, standard);
        if (!held.current) emit("open", "menu");
      }}
      onResponderTerminate={() => {
        clearTimeout(timer.current);
        press.to(1, 160, standard);
      }}
      style={barLook.item ?? { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 6 }}
    >
      <View ref={press.ref} style={[{ alignItems: "center" }, press.style]}>
      <View style={{ width: barLook.icon, height: barLook.icon, marginBottom: 4 }}>
        <Image source={{ uri: BUD.uri }} style={{ width: barLook.icon, height: barLook.icon }} />
        {upd.available ? <UpdateBadge size={Math.round(barLook.icon * 0.5)} /> : null}
      </View>
      <Text numberOfLines={1} style={barLook.label ?? { color: "#FFFFFF", fontSize: 14, fontWeight: "600" }}>
        Bloom
      </Text>
      </View>
    </View>
  );
}

/** Counts Bloom items on screen, so the floating button can hide while one is showing. */
function useCounted(): void {
  react().useEffect(() => {
    report.barItems += 1;
    emit("bar-item", 1);
    return () => {
      report.barItems -= 1;
      emit("bar-item", -1);
    };
  }, []);
}

function Counted(props: { children?: any }): any {
  useCounted();
  return props.children;
}

/**
 * The element Bloom adds to the bar, wrapped in its own safety net. `clone` is one of Discord's
 * own bar buttons relabelled as Bloom (see bar.ts); if it fails to draw, Bloom's own item shows.
 */
export function barItemElement(clone?: any): any {
  const own = h(BarItem, null);
  if (clone) return h(Safe, { name: "bar button", key: "bloom-bar-item", fallback: own }, h(Counted, null, clone));
  return h(Safe, { name: "bar item", key: "bloom-bar-item" }, own);
}
