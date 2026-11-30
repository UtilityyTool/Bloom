// The "Bloom has an update" pop-up: a centered card over a dim background, fading and scaling in
// (about a quarter second). "Later" hides it until Discord restarts; the badge and the menu card
// stay so the update is never lost.
import { BUD } from "../assets";
import { h, react, rn } from "../react";
import { C } from "../theme";
import { canUpdateNow, updateNow, updates } from "../update";
import { Spinner } from "./Spinner";
import { discordIn, useTween } from "./tween";
import { useUpdate } from "./useUpdate";

let dismissedThisLaunch = "";

export function UpdateDialog() {
  const R = react();
  const { View, Text, Image, Pressable } = rn();
  const { available, updating } = useUpdate();
  const [, setTick] = R.useState(0);
  const show = !!available && (dismissedThisLaunch !== available || updating);
  const fade = useTween(0, (v: number) => ({ opacity: v }));
  const card = useTween(0, (v: number) => ({ opacity: v, transform: [{ scale: 0.92 + 0.08 * v }] }));

  R.useEffect(() => {
    if (show) {
      fade.to(1, 220, discordIn);
      card.to(1, 260, discordIn);
    }
  }, [show]);

  if (!show) return null;
  const later = () => {
    dismissedThisLaunch = available;
    setTick((n: number) => n + 1);
  };

  return (
    <View pointerEvents="auto" style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
      <View
        ref={fade.ref}
        style={[{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)" }, fade.style]}
        onStartShouldSetResponder={() => true}
        onResponderRelease={() => (updating ? null : later())}
      />
      <View
        ref={card.ref}
        style={[{ width: "84%", maxWidth: 360, backgroundColor: C.containerHigh, borderRadius: 28, padding: 24 }, card.style]}
      >
        <View style={{ alignItems: "center", marginBottom: 16 }}>
          <View style={{ width: 44, height: 44 }}>
            <Image source={{ uri: BUD.uri }} style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
          </View>
        </View>
        <Text style={{ color: C.onSurface, fontSize: 22, fontWeight: "700", textAlign: "center" }}>
          {updating ? "Updating Bloom" : "Bloom has an update"}
        </Text>
        <Text style={{ color: C.onSurfaceVariant, fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 8 }}>
          {updating
            ? "Downloading the new version. Discord reloads by itself in a moment."
            : canUpdateNow()
              ? `Version ${available} is ready. Discord reloads for a moment to finish, and you stay signed in.`
              : `Version ${available} is ready. This first time, finish it in Bloom Manager by tapping Repair.`}
        </Text>
        {updating ? (
          <View style={{ alignItems: "center", marginTop: 20 }}>
            <View style={{ width: 28, height: 28 }}>
              <Spinner />
            </View>
          </View>
        ) : (
          <View style={{ flexDirection: "row", marginTop: 24 }}>
            <Pressable
              onPress={later}
              accessibilityRole="button"
              style={{ flex: 1, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.outline }}
            >
              <Text style={{ color: C.primary, fontSize: 15, fontWeight: "700" }}>Later</Text>
            </Pressable>
            <Pressable
              onPress={updateNow}
              accessibilityRole="button"
              style={{ flex: 1, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: C.primary, marginLeft: 12 }}
            >
              <Text style={{ color: C.onPrimary, fontSize: 15, fontWeight: "700" }}>Update now</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

void updates;
