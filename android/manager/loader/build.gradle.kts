// Bloom Loader: the small piece that goes inside the Discord app.
// It starts Bloom's own script right before Discord's, then gets out of the way.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "io.github.utilityytool.bloom.loader"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.utilityytool.bloom.loader"
        minSdk = 26
        targetSdk = 35
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "0.2.4-test"
    }

    signingConfigs {
        create("test") {
            storeFile = file("../test-signing.keystore")
            storePassword = "bloomtest"
            keyAlias = "bloom-test"
            keyPassword = "bloomtest"
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("test")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    // Only for compiling. The real Xposed classes come from LSPatch on the phone.
    compileOnly(project(":xposed-stubs"))
}
