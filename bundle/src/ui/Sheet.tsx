// The Bloom bottom sheet. Slides up from the bottom; drag it down, tap outside or press the
// Android back button to close.
import { BUD, WORDMARK } from "../assets";
import { appMemory, jsHeapMB, watchAppMemory } from "../memory";
import { copyText, showToast } from "../native";
import { h, react, rn } from "../react";
import { report, reportText } from "../report";
import { findExports } from "../metro";
import { takeBack } from "../back";
import { C } from "../theme";
import { Speed } from "./Speed";
import { Spinner } from "./Spinner";
import { useUpdate } from "./useUpdate";
import { checkForUpdate, updateNow, updates } from "../update";
import { standard, useTween } from "./tween";
import { Safe } from "./Safe";
import { sheetGesture } from "./gesture";
import { discordIn, discordOut, sheetSpring } from "./tween";

const ICONS = {
  speed: "Speed",
  store: "Get more plugins",
  settings: "Settings",
};

/** Set by the menu while an inner page is showing: returns true if it went back a page. */
const pageBack: { current: (() => boolean) | null } = { current: null };

export function Sheet(props: { visible: boolean; mode: "menu" | "report"; onClose: () => void; onGone?: () => void }) {
  const R = react();
  const { Modal, View, BackHandler } = rn();
  const height = screenHeight(rn().Dimensions);

  // Stay mounted while sliding out.
  const [mounted, setMounted] = R.useState(props.visible);
  // The panel's own height, once laid out; the scrim fades over that distance.
  const panelH = R.useRef(height * 0.6);
  const scrim = useTween(0, (o) => ({ opacity: o }));
  const panel = useTween(
    height,
    (y) => ({ transform: [{ translateY: y }] }),
    (y) => scrim.set(Math.max(0, Math.min(1, 1 - y / panelH.current)))
  );
  // Set when a downward fling closes the sheet, so it leaves at the finger's speed.
  const fling = R.useRef(0);

  const gone = () => {
    setMounted(false);
    props.onGone?.();
  };

  R.useEffect(() => {
    if (props.visible) {
      setMounted(true);
      return;
    }
    if (!mounted) return;
    if (fling.current > 0) {
      // Let go mid-drag: carry on at the finger's speed.
      const v = fling.current;
      fling.current = 0;
      panel.spring(panelH.current + 40, v, sheetSpring, gone);
    } else {
      // Slide down (button, back key, tap outside).
      panel.to(panelH.current + 40, 320, discordOut, gone);
    }
  }, [props.visible]);

  R.useEffect(() => {
    if (!mounted || !props.visible) return;
    // Slide up like Discord's own pages: steady, then easing into place (~310 ms).
    panel.to(0, 310, discordIn);
  }, [mounted, props.visible]);

  // Dragging and swiping, read straight from the finger's touch events. (Discord's own gesture
  // system takes over React Native's usual drag handling, so Bloom doesn't rely on it.)
  //  - Drag down: the sheet follows the finger; let go past a third of the way, or flick, and it
  //    closes, otherwise it springs back. Dragging up stretches a little.
  //  - Swipe left or right: the sheet sinks as you swipe; a swipe past ~70 px (or a quick one)
  //    closes it.
  const touch = R.useRef(null as any);
  const SLOP = 8;
  const follow = (dy: number) => (dy >= 0 ? dy : -Math.min(24, Math.sqrt(-dy) * 2.5));

  const onTouchStart = (e: any) => {
    const n = e.nativeEvent;
    if (!props.visible || (n.touches && n.touches.length > 1)) return;
    touch.current = {
      x: n.pageX,
      y: n.pageY,
      startY: Math.max(0, panel.value.current),
      mode: "" as "" | "down" | "side",
      samples: [{ x: n.pageX, y: n.pageY, t: Date.now() }],
    };
  };

  const onTouchMove = (e: any) => {
    const t = touch.current;
    if (!t) return;
    const n = e.nativeEvent;
    const dx = n.pageX - t.x;
    const dy = n.pageY - t.y;
    t.samples.push({ x: n.pageX, y: n.pageY, t: Date.now() });
    if (t.samples.length > 6) t.samples.shift();
    if (!t.mode) {
      if (Math.abs(dy) > SLOP && Math.abs(dy) >= Math.abs(dx)) t.mode = "down";
      else if (Math.abs(dx) > SLOP * 2 && Math.abs(dx) > Math.abs(dy) * 1.3) t.mode = "side";
      else return;
      sheetGesture.dragging = true;
      report.lastAction = t.mode === "down" ? "drag" : "swipe";
    }
    if (t.mode === "down") panel.set(follow(t.startY + dy));
    else panel.set(t.startY + Math.abs(dx) * 0.6);
  };

  const onTouchEnd = () => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    const mode = t.mode;
    // Let the switch under the finger see "dragging" for this release, then clear it.
    setTimeout(() => (sheetGesture.dragging = false), 0);
    if (!mode) return;
    const a = t.samples[0];
    const b = t.samples[t.samples.length - 1];
    const dt = Math.max(1, b.t - a.t) / 1000;
    const vy = (b.y - a.y) / dt;
    const vx = Math.abs(b.x - a.x) / dt;
    const y = panel.value.current;
    let close = false;
    let speed = 0;
    if (mode === "down") {
      close = vy > 900 || (y > panelH.current / 3 && vy > -300);
      speed = vy;
    } else {
      close = y - t.startY > 42 || vx > 800;
      speed = vx * 0.6;
    }
    if (close) {
      fling.current = Math.max(speed, 1400);
      props.onClose();
    } else {
      panel.spring(0, mode === "down" ? Math.min(0, vy) : 0, sheetSpring);
    }
  };

  // The phone's back button closes the sheet.
  R.useEffect(() => {
    if (!props.visible || !BackHandler) return;
    if (!report.backHints) report.backHints = findBackHints();
    // Stand in front of Discord's screens for the back gesture while the menu is open.
    const back = () => {
      // On an inner page (like Speed), back returns to the menu first.
      if (pageBack.current && pageBack.current()) return;
      props.onClose();
    };
    takeBack(back);
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      report.backEvents += 1;
      back();
      return true;
    });
    return () => {
      takeBack(null);
      try {
        sub?.remove?.();
      } catch {
        // ignore
      }
    };
  }, [props.visible]);

  if (!mounted && !props.visible) return null;
  if (props.visible) report.sheetDrawn += 1;

  const body = (
    <View pointerEvents={props.visible ? "auto" : "none"} style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}>
      <View
        ref={scrim.ref}
        accessible
        accessibilityLabel="Close Bloom"
        onStartShouldSetResponder={() => true}
        onResponderRelease={props.onClose}
        style={[{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: C.scrim }, scrim.style]}
      />
      <View
        ref={panel.ref}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onLayout={(e: any) => {
          const hgt = e?.nativeEvent?.layout?.height;
          if (hgt > 0) panelH.current = hgt;
        }}
        style={[
          {
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: C.surface,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingHorizontal: 16,
            paddingBottom: 28,
          },
          panel.style,
        ]}
      >
        {/* A skirt of the same colour below the panel, so springing or stretching upward never
            shows the screen underneath. */}
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: "100%", height: 800, backgroundColor: C.surface }} />
        <View style={{ alignItems: "center", paddingTop: 14, paddingBottom: 10 }}>
          <View style={{ width: 32, height: 4, borderRadius: 2, backgroundColor: C.outline }} />
        </View>
        <Safe name="sheet content">{props.mode === "report" ? <Report onBack={props.onClose} /> : <Menu />}</Safe>
      </View>
    </View>
  );

  // A Modal draws above everything, including Discord's own pop-up screens. If it fails, Bloom's
  // own layer is used instead.
  return Modal ? (
    <Safe name="modal" fallback={body}>
      <Modal visible transparent statusBarTranslucent animationType="none" onRequestClose={props.onClose}>
        {body}
      </Modal>
    </Safe>
  ) : (
    body
  );
}

function Menu() {
  const R = react();
  const { View, Text, Image, TextInput, Pressable } = rn();
  const [query, setQuery] = R.useState("");
  const [mem, setMem] = R.useState(jsHeapMB());
  const [page, setPage] = R.useState("home" as "home" | "speed");
  // Pages slide in from the side and fade (Material's shared-axis move), about a quarter second.
  const slide = useTween(0, (v: number) => ({ opacity: 1 - v, transform: [{ translateX: v * 40 }] }));

  R.useEffect(() => {
    const t = setInterval(() => setMem(appMemory.latest ? appMemory.latest.total : jsHeapMB()), 2000);
    const stopMem = watchAppMemory(() => setMem(appMemory.latest ? appMemory.latest.total : jsHeapMB()));
    checkForUpdate(); // at most every ten minutes
    try {
      const hi = (globalThis as any).HermesInternal;
      if (hi && !report.hermesCalls) report.hermesCalls = Object.keys(hi).join(", ");
    } catch {
      // ignore
    }
    return () => {
      clearInterval(t);
      stopMem();
    };
  }, []);

  const go = (next: "home" | "speed") => {
    slide.set(1);
    setPage(next);
    slide.to(0, 260, standard);
  };

  R.useEffect(() => {
    pageBack.current = page === "home" ? null : () => (go("home"), true);
    return () => {
      pageBack.current = null;
    };
  }, [page]);

  const content =
    page === "speed" ? (
      <Safe name="speed">
        <Speed onBack={() => go("home")} />
      </Safe>
    ) : (
      <Home mem={mem} query={query} setQuery={setQuery} onSpeed={() => go("speed")} />
    );

  return (
    <View>
      <View ref={slide.ref} style={slide.style}>
        {content}
      </View>
    </View>
  );
}

function Home(props: { mem: number | null; query: string; setQuery: (q: string) => void; onSpeed: () => void }) {
  const { View, Text, Image, TextInput, Pressable } = rn();
  const { mem, query, setQuery } = props;
  const store = () => showToast("The plugin store comes in the next test builds.");

  return (
    <View>
      <Safe name="menu header">
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 4, paddingBottom: 14 }}>
        <Image source={{ uri: BUD.uri }} style={{ width: 28, height: 28, marginRight: 8 }} accessibilityIgnoresInvertColors />
        <Image source={{ uri: WORDMARK.uri }} style={{ width: 102, height: 22 }} accessibilityLabel="Bloom" />
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={props.onSpeed}
          accessibilityLabel={mem ? `Discord is using ${mem} megabytes. Opens Speed.` : "Bloom is working"}
          style={{ flexDirection: "row", alignItems: "center", height: 32, paddingLeft: 10, paddingRight: 12, borderRadius: 16, backgroundColor: C.primaryContainer }}
        >
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.success, marginRight: 6 }} />
          <Text style={{ color: C.onPrimaryContainer, fontSize: 13, fontWeight: "600" }}>{mem ? `${mem} MB` : "Working"}</Text>
        </Pressable>
      </View>
      </Safe>

      <Safe name="update card">
        <UpdateCard />
      </Safe>

      <Safe name="search">
      {TextInput ? (
      <View style={{ flexDirection: "row", alignItems: "center", height: 48, borderRadius: 24, backgroundColor: C.containerHigh, paddingHorizontal: 16 }}>
        <SearchIcon />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search plugins and settings"
          placeholderTextColor={C.onSurfaceVariant}
          style={{ flex: 1, color: C.onSurface, fontSize: 15, paddingVertical: 0 }}
          accessibilityLabel="Search plugins and settings"
        />
      </View>
      ) : null}
      </Safe>

      <Safe name="plugin list">
      <View style={{ paddingHorizontal: 4, paddingTop: 16, paddingBottom: 4 }}>
        <Text style={{ color: C.onSurfaceVariant, fontSize: 13, fontWeight: "600" }}>Plugins</Text>
      </View>
      {/* Bloom starts with no plugins: you choose what to add from the store. */}
      <View style={{ backgroundColor: C.container, borderRadius: 24, padding: 20, marginTop: 6, alignItems: "center" }}>
        <Image source={{ uri: BUD.uri }} style={{ width: 36, height: 36, opacity: 0.9 }} accessibilityIgnoresInvertColors />
        <Text style={{ color: C.onSurface, fontSize: 16, fontWeight: "700", marginTop: 10 }}>No plugins yet</Text>
        <Text style={{ color: C.onSurfaceVariant, fontSize: 13, lineHeight: 18, marginTop: 4, textAlign: "center" }}>
          Bloom starts clean. Add only the ones you want from the store.
        </Text>
        <Pressable
          onPress={store}
          accessibilityRole="button"
          android_ripple={{ color: "rgba(56,30,114,0.2)" }}
          style={{ height: 40, paddingHorizontal: 20, borderRadius: 20, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", marginTop: 14, overflow: "hidden" }}
        >
          <Text style={{ color: C.onPrimary, fontSize: 14, fontWeight: "700" }}>Browse the store</Text>
        </Pressable>
      </View>
      </Safe>

      <View style={{ height: 1, backgroundColor: C.surfaceVariant, marginVertical: 12, marginHorizontal: 4 }} />

      <Safe name="links">
      {[
        { label: ICONS.speed, onPress: props.onSpeed, value: mem ? `${mem} MB` : "" },
        { label: ICONS.store, onPress: store, value: "" },
        { label: ICONS.settings, onPress: () => showToast("Settings comes in a later test build."), value: "" },
        {
          label: "Bloom updates",
          onPress: () => {
            checkForUpdate(true);
            showToast(updates.available ? `Bloom ${updates.available} is ready to install.` : "Checking for a newer Bloom…");
          },
          value: updates.available ? "Update ready" : `Version ${updates.current}`,
        },
        // Temporary, for testing: copies the Bloom report in one tap.
        {
          label: "Copy report (test)",
          onPress: () => {
            const ok = copyText(reportText((globalThis as any).bloom?.version ?? "?"));
            showToast(ok ? "Bloom report copied. Paste it to Claude." : "Bloom couldn't copy the report.");
          },
          value: "",
        },
      ].map((row) => (
        <Pressable
          key={row.label}
          onPress={row.onPress}
          android_ripple={{ color: "rgba(208,188,255,0.12)", borderless: false }}
          style={{ height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, borderRadius: 16 }}
        >
          <Text style={{ color: C.onSurface, fontSize: 16, fontWeight: "500", flex: 1 }}>{row.label}</Text>
          {row.value ? <Text style={{ color: C.onSurfaceVariant, fontSize: 13, marginRight: 8 }}>{row.value}</Text> : null}
          <Text style={{ color: C.outline, fontSize: 18 }}>›</Text>
        </Pressable>
      ))}
      </Safe>
    </View>
  );
}

/** Shown at the top of the menu while an update is waiting. */
function UpdateCard() {
  const { View, Text, Pressable } = rn();
  const { available, updating } = useUpdate();
  if (!available) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: C.primaryContainer, borderRadius: 20, paddingVertical: 12, paddingLeft: 16, paddingRight: 8, marginBottom: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.onPrimaryContainer, fontSize: 15, fontWeight: "700" }}>Bloom {available} is ready</Text>
        <Text style={{ color: C.onPrimaryContainer, fontSize: 13, opacity: 0.85, marginTop: 2 }}>
          {updating ? "Updating… Discord reloads in a moment." : "Discord reloads for a moment to finish."}
        </Text>
      </View>
      {updating ? (
        <View style={{ width: 24, height: 24, marginRight: 12 }}>
          <Spinner />
        </View>
      ) : (
        <Pressable onPress={updateNow} accessibilityRole="button" style={{ height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: C.primary, justifyContent: "center" }}>
          <Text style={{ color: C.onPrimary, fontSize: 14, fontWeight: "700" }}>Update</Text>
        </Pressable>
      )}
    </View>
  );
}

function Report(props: { onBack: () => void }) {
  const { View, Text, Pressable, ScrollView } = rn();
  const rows: Array<[string, string]> = [
    ["Modules seen", String(report.modulesSeen)],
    ["React found", report.react ? `yes (${report.reactVersion}, via ${report.reactHow})` : "no"],
    ["React copies", String(report.reactCopies)],
    ["Renderer", report.rendererVersion || "didn't announce"],
    ["React Native found", report.reactNative ? "yes" : "no"],
    ["Screens", report.appKeys.join(", ") || "none"],
    ["Drawn", report.renderedKeys.join(", ") || "none"],
    ["Bloom UI drawn", report.uiMounted ? `yes (${report.layers} layers)` : "no"],
    ...Object.keys(report.pieces).map((k) => [k, report.pieces[k]] as [string, string]),
    ["JS heap", `${jsHeapMB() ?? "?"} MB`],
    ["Animation", report.animHow || "?"],
  ];
  return (
    <ScrollView>
      <Text style={{ color: C.onSurface, fontSize: 22, fontWeight: "700", paddingHorizontal: 4, marginBottom: 12 }}>Bloom report</Text>
      {rows.map(([k, v]) => (
        <View key={k} style={{ flexDirection: "row", paddingVertical: 8, paddingHorizontal: 4 }}>
          <Text style={{ color: C.onSurfaceVariant, fontSize: 14, flex: 1 }}>{k}</Text>
          <Text style={{ color: C.onSurface, fontSize: 14, fontWeight: "600" }}>{v}</Text>
        </View>
      ))}
      <Text style={{ color: C.onSurfaceVariant, fontSize: 13, fontWeight: "600", paddingHorizontal: 4, marginTop: 12 }}>Problems</Text>
      {(report.errors.length ? report.errors : ["None"]).map((e, i) => (
        <Text key={i} style={{ color: report.errors.length ? C.danger : C.onSurface, fontSize: 13, paddingHorizontal: 4, paddingVertical: 4 }}>{e}</Text>
      ))}
      <Pressable onPress={props.onBack} style={{ height: 48, borderRadius: 24, backgroundColor: C.secondaryContainer, alignItems: "center", justifyContent: "center", marginTop: 16 }}>
        <Text style={{ color: C.onSecondaryContainer, fontSize: 15, fontWeight: "700" }}>Close</Text>
      </Pressable>
    </ScrollView>
  );
}

// A magnifying glass drawn with two views, so it never depends on a font having the glyph.
function SearchIcon() {
  const { View } = rn();
  return (
    <View style={{ width: 20, height: 20, marginRight: 10 }} accessibilityElementsHidden importantForAccessibility="no">
      <View style={{ position: "absolute", left: 2, top: 2, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: C.onSurfaceVariant }} />
      <View style={{ position: "absolute", left: 13, top: 12, width: 6, height: 2, borderRadius: 1, backgroundColor: C.onSurfaceVariant, transform: [{ rotate: "45deg" }] }} />
    </View>
  );
}

/** The screen's height, or a safe default if Discord's screen-size helper doesn't answer. */
function screenHeight(Dimensions: any): number {
  for (const which of ["window", "screen"]) {
    try {
      const h = Dimensions?.get?.(which)?.height;
      if (typeof h === "number" && isFinite(h) && h > 0) return h;
    } catch {
      // try the next one
    }
  }
  return 1000;
}

/**
 * Looks through what Discord has loaded for anything about the back gesture (names only), so the
 * report shows how Discord's own pages catch the phone's swipe-back. Runs once, when the sheet opens.
 */
function findBackHints(): string {
  const hits: string[] = [];
  const pattern = /predictive|backgesture|backnavigation|backpress|onback|enableback|backhandler|backcallback/i;
  findExports((exp: any) => {
    if (hits.length >= 12 || typeof exp !== "object" || !exp) return false;
    for (const k of Object.keys(exp).slice(0, 60)) {
      if (pattern.test(k) && hits.indexOf(k) < 0) {
        const v = exp[k];
        const inner = v && typeof v === "object" ? Object.keys(v).slice(0, 6).join("/") : typeof v;
        hits.push(`${k}:${inner}`);
      }
    }
    return hits.length >= 12;
  });
  return hits.join(", ") || "none";
}
