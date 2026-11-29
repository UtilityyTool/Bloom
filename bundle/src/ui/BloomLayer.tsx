// Bloom's layer on top of Discord: a small floating Bloom button (temporary, until step 2b moves it
// into the profile's bottom bar) and the sheet. Tap = menu, long-press = Bloom report.
import { BUD } from "../assets";
import { h, react, rn } from "../react";
import { report } from "../report";
import { C } from "../theme";
import { Safe } from "./Safe";
import { Sheet } from "./Sheet";

// Bloom is added to every screen layer Discord draws. Some of those layers are never visible,
// so every copy shows its button: only the visible one can actually be seen.
export function BloomLayer() {
  const R = react();
  const { View, Text, Image } = rn();
  const [open, setOpen] = R.useState(false);
  const [mode, setMode] = R.useState("menu" as "menu" | "report");

  R.useEffect(() => {
    report.uiMounted = true;
    report.layers += 1;
    return () => {
      report.layers -= 1;
    };
  }, []);

  // The button is a plain View with touch handlers, so it doesn't depend on Pressable.
  // Hold for half a second to open the Bloom report instead of the menu.
  const holdTimer = R.useRef(null as any);
  const held = R.useRef(false);
  const startTouch = () => {
    held.current = false;
    holdTimer.current = setTimeout(() => {
      held.current = true;
      setMode("report");
      setOpen(true);
    }, 500);
    return true;
  };
  const endTouch = () => {
    clearTimeout(holdTimer.current);
    if (!held.current) {
      setMode("menu");
      setOpen(true);
    }
  };

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Open Bloom"
        accessibilityHint="Hold for the Bloom report"
        onStartShouldSetResponder={startTouch}
        onResponderRelease={endTouch}
        onResponderTerminate={() => clearTimeout(holdTimer.current)}
        style={{
          position: "absolute",
          right: 16,
          bottom: 112,
          width: 52,
          height: 52,
          borderRadius: 26,
          backgroundColor: C.primaryContainer,
          alignItems: "center",
          justifyContent: "center",
          elevation: 6,
        }}
      >
        <Safe name="bud image" fallback={<Text style={{ color: C.onPrimaryContainer, fontSize: 20, fontWeight: "800" }}>B</Text>}>
          <Image source={{ uri: BUD.uri }} style={{ width: 28, height: 28 }} />
        </Safe>
      </View>
      <Safe name="sheet">
        <Sheet visible={open} mode={mode} onClose={() => setOpen(false)} />
      </Safe>
    </View>
  );
}
