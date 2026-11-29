// Bloom's bundle. The Bloom Loader runs this on Discord's JavaScript engine right before
// Discord's own script.
//
// Step 2a: draw Bloom's real menu inside Discord, opened from a small floating Bloom button.
//
// Golden rule: nothing in here may ever stop Discord from opening. Every step is guarded, and
// Bloom's UI sits inside an error boundary, so a mistake means "no Bloom this time", never a crash.

import { onDiscordStarted, watchMetro } from "./metro";
import { listenForRenderer, onCommit } from "./renderer";
import { loadSpeedSettings } from "./ui/Speed";
import { startUpdateChecks } from "./update";
import { installGuards } from "./guard";
import { findBarNow, onScreenUpdate, setBarItem, watchJsx } from "./bar";
import { barItemElement } from "./ui/BarItem";
import { copyText, showToast } from "./native";
import { checkReanimated, react, rn } from "./react";
import { report, reportText } from "./report";
import { setBloomLayer, wrapDiscordRoot } from "./root";
import { BloomLayer } from "./ui/BloomLayer";

export const VERSION = "0.5.7";

declare const globalThis: Record<string, any>;

globalThis.bloom = { version: VERSION, loadedAt: Date.now(), report, findBarNow };

installGuards();
listenForRenderer();
onCommit(onScreenUpdate);
watchMetro();
watchJsx();
setBarItem(barItemElement);
setBloomLayer(BloomLayer);
wrapDiscordRoot();

onDiscordStarted(() => {
  report.started = true;
  setTimeout(() => loadSpeedSettings(), 1500);
  startUpdateChecks(VERSION);
  setTimeout(checkReanimated, 3000);
  // If Bloom's button didn't appear, say why in one line instead of failing silently.
  setTimeout(() => {
    // Test builds: always say what happened. Only when something went wrong, copy the full
    // report so it can be pasted (never touch the clipboard when all is well).
    if (report.uiMounted && report.failedPieces.length === 0 && report.errors.length === 0) {
      showToast(`Bloom ${VERSION}: ready on ${report.layers} layer(s).`);
      return;
    }
    const copied = copyText(reportText(VERSION));
    const tail = copied ? " Report copied, paste it to Claude." : "";
    if (report.uiMounted) {
      showToast(`Bloom ${VERSION}: button shown, but ${report.failedPieces.join(", ") || "something"} failed.${tail}`);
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
    showToast(copied ? `Bloom ${VERSION}: no button.${tail}` : `Bloom ${VERSION}: no button (${why})`);
  }, 6000);
});
