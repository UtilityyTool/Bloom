// Compile-time stand-ins for the few Xposed classes the loader talks to.
// They are never packaged: on the phone, LSPatch (or LSPosed) provides the real ones.
plugins {
    id("com.android.library")
}

android {
    namespace = "io.github.utilityytool.bloom.xposedstubs"
    compileSdk = 36
    defaultConfig { minSdk = 26 }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
