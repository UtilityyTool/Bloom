# Test Bloom on your Android phone

**Current test (step 2a): Bloom's real menu inside Discord.**
If it works, you'll see a "Bloom loaded" pop-up when Discord opens, then a round purple button with
the Bloom bud near the bottom-right corner. Tap it to open the Bloom menu. Long-press it for the
Bloom report (send a screenshot of this if anything looks wrong).

The plugin switches move and show a loader, but the plugins don't do anything yet.

For now you build Bloom into Discord by hand with a free tool called LSPatch.
Later, Bloom Manager will do all of this with one button.

> Bloom is a client mod. Client mods go against Discord's Terms of Service. Use at your own risk.
> Test on an account you don't mind losing.

## What you need

- Your Android phone.
- The normal Discord app from the Play Store, already installed.
- About 10 minutes.

## Step 1: Download the two apps

1. On your phone, open this repo's **Releases** page and find **Test build**.
2. Download **bloom-loader.apk**. You don't need to install it, just keep the file.
3. Open the LSPatch releases page: https://github.com/JingMatrix/LSPatch/releases
4. Download the newest **manager** APK and install it. If Android asks, allow your browser to install apps.

## Step 2: Build Bloom into Discord

1. Open **LSPatch**.
2. Go to the **Manage** tab and tap **+** (add).
3. Choose to pick an app that's already installed, then pick **Discord**.
4. Patch mode: choose **Integrated**. That builds Bloom Loader right into Discord, so it works even if LSPatch isn't running. (The other mode, Local, needs LSPatch open in the background.)
5. Tap **Embed modules**, then pick **bloom-loader.apk** from your Downloads.
6. Tap **Start patch** and wait until it says it's done.

## Step 3: Install the patched Discord

1. LSPatch will offer to install the patched Discord. Tap **Install**.
2. Android will say it conflicts with the Discord you have. That's expected: the patched copy is signed by LSPatch, not Discord.
   Uninstall the normal Discord when it asks, then install the patched one.
3. Open Discord and log in again.

## Step 4: Check it worked

- You should see **"Bloom loaded"**, then the round Bloom button. Tap it: the menu slides up.
- Drag the little handle down, tap outside, or press back to close it.
- If you see **"Bloom 0.3.0: no button (...)"**, screenshot it.
- If you see **"Bloom couldn't start on this Discord version"**, send a screenshot plus your Discord version (Settings, scroll to the bottom).
- If you see nothing at all, send a screenshot of LSPatch's **Logs** tab, if it has one, and say which Discord version you have.

## If Discord keeps crashing

Bloom has a safe mode. If Discord crashes three launches in a row with Bloom, the next launch opens
Discord with Bloom switched off and shows a pop-up starting "Bloom turned itself off…" with the
crash reason, and copies the full crash details to your clipboard. Paste them to Claude. Installing a newer test build turns Bloom back on.

## Going back to normal Discord

Uninstall the patched Discord and install Discord again from the Play Store. Nothing else on your phone was changed.

## Updating to a newer test build

From loader 0.3.0 on, most updates need **no re-patching**: each time Discord opens, Bloom quietly
downloads the newest bundle from this repo's Test build and uses it the *next* time Discord opens.
So after a new test build: open Discord, close it fully (swipe it away), open it again.

Only when a test build says the **loader** changed do you need to download **bloom-loader.apk**,
patch Discord again in LSPatch, and install. It installs over your patched copy, so you stay logged in.
