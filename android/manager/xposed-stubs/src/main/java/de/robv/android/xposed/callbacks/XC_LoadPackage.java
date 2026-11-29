package de.robv.android.xposed.callbacks;

import android.content.pm.ApplicationInfo;

/** Stand-in for the "an app is starting" callback data. Not packaged. */
public abstract class XC_LoadPackage {
    public static final class LoadPackageParam {
        public String packageName;
        public String processName;
        public ClassLoader classLoader;
        public ApplicationInfo appInfo;
        public boolean isFirstApplication;
    }
}
