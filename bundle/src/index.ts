// Bloom's bundle, step 1: prove we run inside Discord, before Discord's own code.
//
// What happens:
//  1. The Bloom Loader runs this file on Discord's JavaScript engine, right before Discord's script.
//  2. We wait for Discord's script to set up its module system (Metro) and start the app.
//  3. Once Discord has started, we show a "Hello from Bloom" toast.
//
// Golden rule: nothing in here may ever stop Discord from opening. Every step is wrapped
// so a mistake only means "no Bloom this time", never a crash.

import { onDiscordStarted } from "./startup";
import { showToast } from "./native";

export const VERSION = "0.1.0";

declare const globalThis: Record<string, any>;

globalThis.bloom = {
  version: VERSION,
  loadedAt: Date.now(),
  started: false,
};

onDiscordStarted(() => {
  globalThis.bloom.started = true;
  showToast(`Hello from Bloom ${VERSION}`);
});
