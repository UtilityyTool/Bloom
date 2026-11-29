// Bloom's bundle. The Bloom Loader runs this on Discord's JavaScript engine right before
// Discord's own script.
//
// Step 2a: draw Bloom's real menu inside Discord, opened from a small floating Bloom button.
//
// Golden rule: nothing in here may ever stop Discord from opening. Every step is guarded, and
// Bloom's UI sits inside an error boundary, so a mistake means "no Bloom this time", never a crash.

import { onDiscordStarted, watchMetro } from "./metro";
import { showToast } from "./native";
import { report } from "./report";
import { setBloomLayer, wrapDiscordRoot } from "./root";
import { BloomLayer } from "./ui/BloomLayer";

export const VERSION = "0.2.0";

declare const globalThis: Record<string, any>;

globalThis.bloom = { version: VERSION, loadedAt: Date.now(), report };

watchMetro();
setBloomLayer(BloomLayer);
wrapDiscordRoot();

onDiscordStarted(() => {
  // If Bloom's button didn't appear, say why in one line instead of failing silently.
  setTimeout(() => {
    if (report.uiMounted) return;
    const why = !report.rootWrapped
      ? "couldn't find Discord's app root"
      : !report.react || !report.reactNative
        ? "couldn't find React Native"
        : report.errors[0] ?? "unknown";
    showToast(`Bloom ${VERSION}: no button (${why})`);
  }, 6000);
});
