// Bloom's bundle. The Bloom Loader runs this on Discord's JavaScript engine right before
// Discord's own script.
//
// Step 2a: draw Bloom's real menu inside Discord, opened from a small floating Bloom button.
//
// Golden rule: nothing in here may ever stop Discord from opening. Every step is guarded, and
// Bloom's UI sits inside an error boundary, so a mistake means "no Bloom this time", never a crash.

import { onDiscordStarted, watchMetro } from "./metro";
import { listenForRenderer } from "./renderer";
import { showToast } from "./native";
import { react, rn } from "./react";
import { report } from "./report";
import { setBloomLayer, wrapDiscordRoot } from "./root";
import { BloomLayer } from "./ui/BloomLayer";

export const VERSION = "0.2.6";

declare const globalThis: Record<string, any>;

globalThis.bloom = { version: VERSION, loadedAt: Date.now(), report };

listenForRenderer();
watchMetro();
setBloomLayer(BloomLayer);
wrapDiscordRoot();

onDiscordStarted(() => {
  // If Bloom's button didn't appear, say why in one line instead of failing silently.
  setTimeout(() => {
    // Test builds: always say what happened, so a missing button can be explained from one pop-up.
    if (report.uiMounted) {
      showToast(`Bloom ${VERSION}: button on ${report.layers} layer(s). React ${report.reactVersion} via ${report.reactHow}, ${report.reactCopies} copies`);
      return;
    }
    // Look again now so the message names the real reason.
    try {
      react();
    } catch {
      // recorded in the report
    }
    try {
      rn();
    } catch {
      // recorded in the report
    }
    const why = !report.rootWrapped
      ? "couldn't find Discord's app root"
      : !report.react
        ? "couldn't find React"
        : report.missing.length
          ? `missing ${report.missing.join(", ")}`
          : (report.errors[0] ? `[React ${report.reactVersion}/${report.reactHow}/${report.reactCopies}x, renderer ${report.rendererVersion || "?"}] ${report.errors[0]}` : null) ??
            `screens ${report.appKeys.join("/") || "-"}, drawn ${report.renderedKeys.join("/") || "-"}`;
    showToast(`Bloom ${VERSION}: no button (${why})`);
  }, 6000);
});
