// Bloom's layer on top of Discord: a small floating Bloom button (temporary, until step 2b moves it
// into the profile's bottom bar) and the sheet. Tap = menu, long-press = Bloom report.
import { BUD } from "../assets";
import { h, react, rn } from "../react";
import { copyText, showToast } from "../native";
import { report, reportText } from "../report";
import { C } from "../theme";
import { Safe } from "./Safe";
import { Sheet } from "./Sheet";
import { UpdateDialog } from "./UpdateDialog";
import { on } from "../bus";
import { barFound, findBarNow } from "../bar";

// Bloom is added to every screen layer Discord draws. Some of those layers are never visible,
// so every copy shows its button: only the visible one can actually be seen.
let layerCount = 0;

export function BloomLayer() {
  const R = react();
  const { View, Text, Image } = rn();
  const [open, setOpen] = R.useState(false);
  // True from opening until the sheet has fully slid away, so the button never shows on top of it.
  const [sheetUp, setSheetUp] = R.useState(false);
  const [mode, setMode] = R.useState("menu" as "menu" | "report");

  // How many Bloom items are in Discord's profile bar right now. While there's one, the floating
  // button hides; it comes back on screens without the bar.
  const [barItems, setBarItems] = R.useState(0);
  // Once Bloom has shown up in the profile bar, the floating button isn't needed anywhere.
  const [barSeen, setBarSeen] = R.useState(false);

  // Which copy of the layer this is (Discord can draw more than one).
  const layerIndex = R.useRef(-1);
  if (layerIndex.current < 0) layerIndex.current = layerCount++;

  R.useEffect(() => {
    report.uiMounted = true;
    report.layers += 1;
    const offOpen = on("open", (m: "menu" | "report") => {
      setMode(m ?? "menu");
      setSheetUp(true);
      setOpen(true);
    });
    const offBar = on("bar-item", (delta: number) => {
      setBarItems((n: number) => Math.max(0, n + delta));
      if (delta > 0) setBarSeen(true);
    });
    return () => {
      report.layers -= 1;
      offOpen();
      offBar();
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
      // Holding looks for the profile bar on this screen (if not found yet) and copies the report.
      report.lastAction = "hold";
      const result = barFound() ? "" : findBarNow() + " ";
      const copied = copyText(reportText((globalThis as any).bloom?.version ?? "?"));
      showToast(result + (copied ? "Report copied." : ""));
    }, 600);
    return true;
  };
  const endTouch = () => {
    clearTimeout(holdTimer.current);
    if (!held.current) {
      report.lastAction = "tap";
      report.taps += 1;
      setMode("menu");
      setSheetUp(true);
      setOpen(true);
    }
  };

  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}>
      {open || sheetUp || barItems > 0 || barSeen ? null : (
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Open Bloom"
        accessibilityHint="Hold for the Bloom report"
        onStartShouldSetResponder={startTouch}
        onResponderRelease={endTouch}
        onResponderTerminationRequest={() => false}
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
      )}
      <Safe name="sheet" resetKey={report.taps}>
        <Sheet visible={open} mode={mode} onClose={() => setOpen(false)} onGone={() => setSheetUp(false)} />
      </Safe>
      {/* Only the first layer shows the update pop-up, so it never appears twice. */}
      {layerIndex.current === 0 ? (
        <Safe name="update dialog">
          <UpdateDialog />
        </Safe>
      ) : null}
    </View>
  );
}
