# Test Bloom on your Android phone (step 1)

This test shows one thing: **Bloom can run inside the real Discord app without root.**
If it works, you'll see two small pop-ups at the bottom of the screen when Discord opens:
"Bloom loaded", then "Hello from Bloom 0.1.0" a couple of seconds later.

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

- You should see **"Bloom loaded"**, then **"Hello from Bloom 0.1.0"**.
- If you see **"Bloom couldn't start on this Discord version"**, send a screenshot plus your Discord version (Settings, scroll to the bottom).
- If you see nothing at all, send a screenshot of LSPatch's **Logs** tab, if it has one, and say which Discord version you have.

## Going back to normal Discord

Uninstall the patched Discord and install Discord again from the Play Store. Nothing else on your phone was changed.
