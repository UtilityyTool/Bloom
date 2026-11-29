// The Bloom bottom sheet. Slides up from the bottom (native-thread spring), drag the handle down
// or tap outside to close, Android back button closes too.
import { BUD, WORDMARK } from "../assets";
import { jsHeapMB } from "../memory";
import { showToast } from "../native";
import { DEFAULT_ON, PLUGINS } from "../plugins";
import { h, react, rn } from "../react";
import { report } from "../report";
import { C, SPRING } from "../theme";
import { Spinner } from "./Spinner";
import { Switch } from "./Switch";
import { useAnimValue } from "./anim";
import { Safe } from "./Safe";

const ICONS = {
  speed: "Speed",
  store: "Get more plugins",
  settings: "Settings",
};

export function Sheet(props: { visible: boolean; mode: "menu" | "report"; onClose: () => void }) {
  const R = react();
  const { Modal, View, Pressable, Animated, PanResponder, Dimensions } = rn();
  const height = screenHeight(Dimensions);
  const slide = useAnimValue(height);
  const fade = useAnimValue(0);
  const animated = !!(slide && fade);
  const [shown, setShown] = R.useState(false);

  R.useEffect(() => {
    if (!animated) {
      // No animation available: just show or hide.
      setShown(props.visible);
      return;
    }
    if (props.visible) {
      setShown(true);
      slide.setValue(height);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.spring(slide, { toValue: 0, useNativeDriver: true, ...SPRING }),
      ]).start();
    } else if (shown) {
      Animated.parallel([
        Animated.timing(fade, { toValue: 0, duration: 160, useNativeDriver: true }),
        Animated.timing(slide, { toValue: height, duration: 200, useNativeDriver: true }),
      ]).start(() => setShown(false));
    }
  }, [props.visible]);

  const drag = R.useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e: any, g: any) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_e: any, g: any) => {
        if (slide && g.dy > 0) slide.setValue(g.dy);
      },
      onPanResponderRelease: (_e: any, g: any) => {
        if (g.dy > 90 || g.vy > 1.2) props.onClose();
        else if (slide) Animated.spring(slide, { toValue: 0, useNativeDriver: true, ...SPRING }).start();
      },
    }),
  ).current;

  if (!shown && !props.visible) return null;
  report.sheetDrawn += 1;

  // Normally the sheet opens in a Modal (above everything, back button closes it). If this Discord
  // build has no Modal we can use, it's drawn in Bloom's own full-screen layer instead.
  const body = (
    <View style={{ flex: 1 }}>
      <Safe name="sheet scrim">
        <Animated.View
          accessible
          accessibilityLabel="Close Bloom"
          onStartShouldSetResponder={() => true}
          onResponderRelease={props.onClose}
          style={{ flex: 1, backgroundColor: C.scrim, opacity: fade ?? 1 }}
        />
      </Safe>
      <Safe name="sheet panel">
      <Animated.View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          maxHeight: height * 0.88,
          backgroundColor: C.surface,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          paddingHorizontal: 16,
          paddingBottom: 28,
          transform: [{ translateY: slide ?? 0 }],
        }}
      >
        <Safe name="drag handle">
          <View {...drag.panHandlers} style={{ alignItems: "center", paddingTop: 14, paddingBottom: 10 }}>
            <View style={{ width: 32, height: 4, borderRadius: 2, backgroundColor: C.outline }} />
          </View>
        </Safe>
        <Safe name="sheet content">{props.mode === "report" ? <Report onBack={props.onClose} /> : <Menu />}</Safe>
      </Animated.View>
      </Safe>
    </View>
  );

  return Modal ? (
    <Modal visible transparent statusBarTranslucent animationType="none" onRequestClose={props.onClose}>
      {body}
    </Modal>
  ) : (
    <View style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}>{body}</View>
  );
}

function Menu() {
  const R = react();
  const { View, Text, Image, TextInput, Pressable } = rn();
  const [on, setOn] = R.useState(DEFAULT_ON);
  const [loading, setLoading] = R.useState({} as Record<string, boolean>);
  const [query, setQuery] = R.useState("");
  const [mem, setMem] = R.useState(jsHeapMB());

  R.useEffect(() => {
    const t = setInterval(() => setMem(jsHeapMB()), 2000);
    return () => clearInterval(t);
  }, []);

  const toggle = (id: string) => {
    if (loading[id]) return;
    if (on[id]) {
      setOn({ ...on, [id]: false });
      return;
    }
    setLoading((l: any) => ({ ...l, [id]: true }));
    setTimeout(() => {
      setLoading((l: any) => ({ ...l, [id]: false }));
      setOn((o: any) => ({ ...o, [id]: true }));
    }, 900);
  };

  const q = query.trim().toLowerCase();
  const list = PLUGINS.filter((p) => !q || p.name.toLowerCase().includes(q));
  const count = PLUGINS.filter((p) => on[p.id]).length;

  return (
    <View>
      <Safe name="menu header">
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 4, paddingBottom: 14 }}>
        <Image source={{ uri: BUD.uri }} style={{ width: 28, height: 28, marginRight: 8 }} accessibilityIgnoresInvertColors />
        <Image source={{ uri: WORDMARK.uri }} style={{ width: 102, height: 22 }} accessibilityLabel="Bloom" />
        <View style={{ flex: 1 }} />
        <View
          accessibilityLabel={mem ? `Discord's JavaScript is using ${mem} megabytes` : "Bloom is working"}
          style={{ flexDirection: "row", alignItems: "center", height: 32, paddingLeft: 10, paddingRight: 12, borderRadius: 16, backgroundColor: C.primaryContainer }}
        >
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.success, marginRight: 6 }} />
          <Text style={{ color: C.onPrimaryContainer, fontSize: 13, fontWeight: "600" }}>{mem ? `${mem} MB` : "Working"}</Text>
        </View>
      </View>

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
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4, paddingTop: 16, paddingBottom: 4 }}>
        <Text style={{ color: C.onSurfaceVariant, fontSize: 13, fontWeight: "600" }}>Plugins</Text>
        <Text style={{ color: C.onSurfaceVariant, fontSize: 13, fontWeight: "600" }}>{`${count} of ${PLUGINS.length} on`}</Text>
      </View>

      {list.map((p) => (
        <View key={p.id} style={{ flexDirection: "row", alignItems: "center", height: 60, paddingHorizontal: 4 }}>
          <View style={{ width: 40, height: 40, borderRadius: 14, marginRight: 14, alignItems: "center", justifyContent: "center", backgroundColor: loading[p.id] ? "transparent" : p.tile }}>
            {loading[p.id] ? <Spinner /> : <Text style={{ color: p.tileText, fontSize: 13, fontWeight: "800" }}>{p.short}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.onSurface, fontSize: 16, fontWeight: "600" }}>{p.name}</Text>
            <Text style={{ color: C.onSurfaceVariant, fontSize: 12, marginTop: 1 }}>{loading[p.id] ? "Starting…" : p.access}</Text>
          </View>
          <Switch on={!!on[p.id] || !!loading[p.id]} onToggle={() => toggle(p.id)} label={p.name} />
        </View>
      ))}
      {list.length === 0 ? (
        <Text style={{ color: C.onSurfaceVariant, fontSize: 14, paddingHorizontal: 4, paddingVertical: 14 }}>No plugins match that.</Text>
      ) : null}

      </Safe>

      <View style={{ height: 1, backgroundColor: C.surfaceVariant, marginVertical: 8, marginHorizontal: 4 }} />

      <Safe name="links">

      {[ICONS.speed, ICONS.store, ICONS.settings].map((label) => (
        <Pressable
          key={label}
          onPress={() => showToast(`${label} comes in a later test build`)}
          android_ripple={{ color: "rgba(208,188,255,0.12)", borderless: false }}
          style={{ height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, borderRadius: 16 }}
        >
          <Text style={{ color: C.onSurface, fontSize: 16, fontWeight: "500", flex: 1 }}>{label}</Text>
          {label === ICONS.speed && mem ? <Text style={{ color: C.onSurfaceVariant, fontSize: 13, marginRight: 8 }}>{`${mem} MB`}</Text> : null}
          <Text style={{ color: C.outline, fontSize: 18 }}>›</Text>
        </Pressable>
      ))}
      </Safe>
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
