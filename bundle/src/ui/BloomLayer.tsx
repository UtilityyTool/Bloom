// Bloom's layer on top of Discord: a small floating Bloom button (temporary, until step 2b moves it
// into the profile's bottom bar) and the sheet. Tap = menu, long-press = Bloom report.
import { BUD } from "../assets";
import { h, react, rn } from "../react";
import { report } from "../report";
import { C } from "../theme";
import { Sheet } from "./Sheet";

// Bloom is added to every screen layer Discord draws. Some of those layers are never visible,
// so every copy shows its button: only the visible one can actually be seen.
export function BloomLayer(props: { screen?: string }) {
  const R = react();
  const { View, Pressable, Image } = rn();
  const [open, setOpen] = R.useState(false);
  const [mode, setMode] = R.useState("menu" as "menu" | "report");

  R.useEffect(() => {
    report.uiMounted = true;
    report.layers += 1;
    return () => {
      report.layers -= 1;
    };
  }, []);

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open Bloom"
        accessibilityHint="Long-press for the Bloom report"
        onPress={() => {
          setMode("menu");
          setOpen(true);
        }}
        onLongPress={() => {
          setMode("report");
          setOpen(true);
        }}
        android_ripple={{ color: "rgba(234,221,255,0.2)", borderless: true, radius: 28 }}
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
        <Image source={{ uri: BUD.uri }} style={{ width: 28, height: 28 }} />
      </Pressable>
      <Sheet visible={open} mode={mode} onClose={() => setOpen(false)} />
    </View>
  );
}
