package de.robv.android.xposed;

import java.lang.reflect.Member;

/** Stand-in for the bridge that installs hooks and writes to the module log. Not packaged. */
public final class XposedBridge {
    private XposedBridge() {}

    public static void log(String text) {}

    public static void log(Throwable t) {}

    public static XC_MethodHook.Unhook hookMethod(Member method, XC_MethodHook callback) { return null; }
}
