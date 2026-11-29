package de.robv.android.xposed;

/** Stand-in: called once before the module is used, with where the module's APK lives. Not packaged. */
public interface IXposedHookZygoteInit extends IXposedMod {
    void initZygote(StartupParam startupParam) throws Throwable;

    final class StartupParam {
        public String modulePath;
        public boolean startsSystemServer;
    }
}
