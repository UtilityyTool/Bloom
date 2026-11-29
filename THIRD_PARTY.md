# Third-party software in Bloom

## LSPatch (GPL-3.0)
https://github.com/JingMatrix/LSPatch

Bloom Manager uses LSPatch's patching engine to build Bloom into Discord on the phone, without root.
CI downloads the LSPatch v1.2 release jar and builds it into the Manager (see
`.github/workflows/android-manager.yml`); it isn't stored in this repository.

`android/manager/app/src/main/assets/patch-keystore.bks` is LSPatch's public, built-in test signing key
(from LSPatch's manager), so a Discord that LSPatch patched earlier updates in place. Because the key is
public, it's only for test builds; release builds will use Bloom's own key.

LSPatch itself bundles further open-source libraries (LSPosed/Vector, apksig, apkzlib, Guava, Bouncy Castle,
Gson, JCommander, Commons IO, ManifestEditor, AXML), each under its own licence.
