// The Speed page, inside the Bloom sheet (design: "Speed on Android").
//
// What it reads today: the memory of Discord's JavaScript engine (Hermes), which covers Discord's
// own JavaScript as well as Bloom's. The whole app's memory (images, video, graphics) needs a
// reading from Android itself, which comes with the next loader update. The switches are laid out
// and remembered for this session; each one gets wired up in the following test builds.
import { appMemory, freeUpNow, jsHeap, tryFreeMemory, watchAppMemory } from "../memory";
import { loaderCan } from "../native";
import { h, react, rn } from "../react";
import { report } from "../report";
import { C } from "../theme";
import { Spinner } from "./Spinner";
import { Switch } from "./Switch";
import { getSetting, loadSettings, setSetting } from "../storage";
import { applySpeed } from "../speed";

type Opt = { id: string; name: string; desc: string };
const OPTS: Opt[] = [
  { id: "background", name: "Lighter in the background", desc: "Frees memory while Discord is in the background." },
  { id: "guard", name: "Memory guard", desc: "Refreshes Discord if it gets too big while you're away. Never during calls." },
  { id: "calm", name: "Calmer animations", desc: "Paused for now while it is rebuilt safely." },
  { id: "tracking", name: "Block crash tracking", desc: "Stops Discord sending crash and error reports." },
];
const LIMITS: Array<[string, string]> = [
  ["500", "500 MB"],
  ["750", "750 MB"],
  ["1000", "1 GB"],
];

// Saved on the phone (see storage.ts); loaded when Discord starts.
export const speedSettings: { on: Record<string, boolean>; limit: string } = {
  on: { background: false, guard: false, calm: false, tracking: false },
  limit: "750",
};
/** Called once Discord has started (its storage is loaded by then). */
export function loadSpeedSettings(done?: () => void): void {
  loadSettings(() => {
    speedSettings.on = { ...speedSettings.on, ...getSetting("speed.on", {}) };
    speedSettings.limit = getSetting("speed.limit", speedSettings.limit);
    applySpeed(speedSettings.on, speedSettings.limit);
    done?.();
  });
}

export function Speed(props: { onBack: () => void }) {
  const R = react();
  const { View, Text, Pressable } = rn();
  const [heap, setHeap] = R.useState(jsHeap());
  const [on, setOn] = R.useState(speedSettings.on);
  const [limit, setLimit] = R.useState(speedSettings.limit);
  const [freeing, setFreeing] = R.useState(false);
  const [freeMsg, setFreeMsg] = R.useState("");

  const [, setMemTick] = R.useState(0);
  R.useEffect(() => watchAppMemory(() => setMemTick((n: number) => n + 1)), []);
  const app = appMemory.latest;
  const hasLoaderSpeed = loaderCan("set");

  R.useEffect(() => {
    // In case the page opens before saved settings finished loading.
    loadSpeedSettings(() => {
      setOn(speedSettings.on);
      setLimit(speedSettings.limit);
    });
    const t = setInterval(() => setHeap(jsHeap()), 1500);
    return () => clearInterval(t);
  }, []);

  const toggle = (id: string) => {
    const next = { ...on, [id]: !on[id] };
    speedSettings.on = next;
    setSetting("speed.on", next);
    applySpeed(next, speedSettings.limit);
    setOn(next);
  };
  const pick = (id: string) => {
    speedSettings.limit = id;
    setSetting("speed.limit", id);
    applySpeed(speedSettings.on, id);
    setLimit(id);
  };
  const freeUp = () => {
    if (freeing) return;
    setFreeing(true);
    setFreeMsg("");
    // Loader 0.5.2+: the full clean-up (image caches, Android's memory clean-up).
    const viaLoader = freeUpNow((msg) => {
      setHeap(jsHeap());
      setFreeing(false);
      setFreeMsg(msg);
    });
    if (viaLoader) return;
    // Older loader: give the spinner a frame to show before the (short) clean-up pause.
    setTimeout(() => {
      const result = tryFreeMemory();
      setHeap(jsHeap());
      setFreeing(false);
      setFreeMsg(result);
    }, 60);
  };

  const used = heap ? heap.usedMB : null;
  const pct = heap && heap.reservedMB > 0 ? Math.max(4, Math.min(100, Math.round((heap.usedMB / heap.reservedMB) * 100))) : 0;

  return (
    <View>
      {/* Top bar: back + title */}
      <View style={{ flexDirection: "row", alignItems: "center", marginLeft: -8, marginBottom: 8 }}>
        <Pressable
          onPress={props.onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          android_ripple={{ color: "rgba(208,188,255,0.16)", borderless: true, radius: 24 }}
          style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
        >
          <BackChevron />
        </Pressable>
        <Text style={{ color: C.onSurface, fontSize: 22, fontWeight: "800" }}>Speed</Text>
      </View>

      {/* Memory card */}
      <View style={{ backgroundColor: C.container, borderRadius: 24, paddingVertical: 18, paddingHorizontal: 20 }}>
        <Text style={{ color: C.onSurfaceVariant, fontSize: 13, fontWeight: "600" }}>{app ? "Discord is using" : "Discord's JavaScript is using"}</Text>
        <Text style={{ color: C.onSurface, fontSize: 40, fontWeight: "800", marginTop: 2, marginBottom: 12 }}>
          {app ? `${app.total} MB` : used != null ? `${used} MB` : "—"}
        </Text>
        {app ? (
          <View>
            {/* One bar split into what the memory is used for. */}
            <View style={{ height: 10, borderRadius: 5, backgroundColor: C.secondaryContainer, overflow: "hidden", flexDirection: "row" }}>
              {[
                [app.java, C.primary],
                [app.native, "#B69DF8"],
                [app.graphics, "#EFB8C8"],
                [app.code, "#A6D396"],
                [app.other ?? 0, "#F2B8B5"],
                [app.system ?? 0, "#938F99"],
              ].map(([mb, color]: any, i: number) => (
                <View key={i} style={{ height: 10, width: `${Math.max(0, Math.min(100, (mb / Math.max(1, app.total)) * 100))}%`, backgroundColor: color }} />
              ))}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 10 }}>
              {[
                ["App data", app.java, C.primary],
                ["Engine", app.native, "#B69DF8"],
                ["Images & graphics", app.graphics, "#EFB8C8"],
                ["Code", app.code, "#A6D396"],
                ...(app.other != null ? [["Other app memory", app.other, "#F2B8B5"]] : []),
                ...(app.system != null ? [["Android's share", app.system, "#938F99"]] : []),
              ].map(([label, mb, color]: any) => (
                <View key={label} style={{ flexDirection: "row", alignItems: "center", marginRight: 14, marginBottom: 4 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginRight: 6 }} />
                  <Text style={{ color: C.onSurfaceVariant, fontSize: 12 }}>{`${label} ${mb} MB`}</Text>
                </View>
              ))}
            </View>
            <Text style={{ color: C.onSurfaceVariant, fontSize: 12, marginTop: 4 }}>
              {`Bloom and Discord's code: ${used ?? "?"} MB of that. Updates every 3 seconds.`}
            </Text>
          </View>
        ) : (
          <View>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: C.secondaryContainer, overflow: "hidden" }}>
              <View style={{ height: 10, width: `${pct}%`, borderRadius: 5, backgroundColor: C.primary }} />
            </View>
            <Text style={{ color: C.onSurfaceVariant, fontSize: 12, marginTop: 8 }}>
              {heap ? `${heap.usedMB} MB in use of ${heap.reservedMB} MB set aside.` : "Bloom can't read memory on this phone yet."}
            </Text>
            <Text style={{ color: C.onSurfaceVariant, fontSize: 12, marginTop: 4 }}>
              {hasLoaderSpeed ? "Reading the whole app's memory…" : "Repair Bloom in Bloom Manager to see the whole app's memory here."}
            </Text>
          </View>
        )}
      </View>

      {/* Free up memory */}
      <Pressable
        onPress={freeUp}
        accessibilityRole="button"
        android_ripple={{ color: "rgba(232,222,248,0.14)" }}
        style={{ height: 52, marginTop: 12, borderRadius: 26, backgroundColor: C.secondaryContainer, flexDirection: "row", alignItems: "center", justifyContent: "center", overflow: "hidden" }}
      >
        {freeing ? (
          <View style={{ width: 22, height: 22, marginRight: 10 }}>
            <Spinner />
          </View>
        ) : null}
        <Text style={{ color: C.onSecondaryContainer, fontSize: 15, fontWeight: "700" }}>
          {freeing ? "Freeing up memory…" : freeMsg || "Free up memory now"}
        </Text>
      </Pressable>

      {/* Options */}
      <View style={{ backgroundColor: C.container, borderRadius: 24, paddingVertical: 6, paddingHorizontal: 16, marginTop: 12 }}>
        {OPTS.map((o) =>
          h(
            View,
            { key: o.id },
            <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: 12 }}>
              <View style={{ flex: 1, marginRight: 14 }}>
                <Text style={{ color: C.onSurface, fontSize: 16, fontWeight: "500" }}>{o.name}</Text>
                <Text style={{ color: C.onSurfaceVariant, fontSize: 13, lineHeight: 18, marginTop: 2 }}>{o.desc}</Text>
              </View>
              <Switch on={!!on[o.id]} onToggle={() => toggle(o.id)} label={o.name} />
            </View>,
            o.id === "guard" && on.guard ? (
              <View style={{ flexDirection: "row", backgroundColor: C.containerHigh, borderRadius: 20, padding: 4, marginBottom: 8 }}>
                {LIMITS.map(([id, label]) => (
                  <Pressable
                    key={id}
                    onPress={() => pick(id)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: id === limit }}
                    style={{ flex: 1, height: 36, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: id === limit ? C.secondaryContainer : "transparent" }}
                  >
                    <Text style={{ color: id === limit ? C.onSecondaryContainer : C.onSurfaceVariant, fontSize: 13, fontWeight: "600" }}>{label}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null
          )
        )}
      </View>
      <Text style={{ color: C.onSurfaceVariant, fontSize: 12, paddingHorizontal: 8, marginTop: 10 }}>
        {hasLoaderSpeed
          ? `Test build: everything works except Calmer animations, which is being rebuilt.${app && app.lighter ? " Last background clean-up: " + app.lighter + "." : ""}${app && app.guard ? " Memory guard: " + app.guard + "." : ""}`
          : "Test build: repair Bloom in Bloom Manager once to turn on Lighter in the background and Memory guard."}
      </Text>
    </View>
  );
}

/** A "‹" drawn with two small bars, so it never depends on a font. */
function BackChevron() {
  const { View } = rn();
  const bar = { position: "absolute", left: 6, width: 11, height: 2, borderRadius: 1, backgroundColor: C.onSurface };
  return (
    <View style={{ width: 24, height: 24 }} accessibilityElementsHidden importantForAccessibility="no">
      <View style={[bar, { top: 8, transform: [{ rotate: "-45deg" }] }]} />
      <View style={[bar, { top: 15, transform: [{ rotate: "45deg" }] }]} />
    </View>
  );
}

void report;
