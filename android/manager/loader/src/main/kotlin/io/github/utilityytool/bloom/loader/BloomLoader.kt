package io.github.utilityytool.bloom.loader

import android.app.Application
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.widget.Toast
import de.robv.android.xposed.IXposedHookLoadPackage
import de.robv.android.xposed.IXposedHookZygoteInit
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import de.robv.android.xposed.callbacks.XC_LoadPackage
import java.io.File
import java.lang.reflect.Method
import java.util.Collections
import java.util.WeakHashMap
import java.util.zip.ZipFile

/**
 * Runs inside Discord. When React Native is about to run Discord's own script, we run
 * Bloom's script first on the same JavaScript engine, then let Discord carry on as normal.
 *
 * Rule for everything in here: if anything goes wrong, log it and leave Discord alone.
 * Bloom must never be the reason Discord fails to open.
 */
class BloomLoader : IXposedHookZygoteInit, IXposedHookLoadPackage {

    override fun initZygote(startupParam: IXposedHookZygoteInit.StartupParam) {
        modulePath = startupParam.modulePath
    }

    override fun handleLoadPackage(lpparam: XC_LoadPackage.LoadPackageParam) {
        if (lpparam.packageName != DISCORD_PACKAGE || !lpparam.isFirstApplication) return
        log("Discord is starting (${lpparam.processName})")

        val hook = object : XC_MethodHook() {
            override fun beforeHookedMethod(param: MethodHookParam) {
                val delegate = param.thisObject ?: return
                try {
                    injectInto(delegate)
                } catch (t: Throwable) {
                    log("Couldn't start Bloom, Discord will open without it", t)
                }
            }
        }

        var hooked = 0
        for (className in SCRIPT_RUNNERS) {
            val runner = try {
                Class.forName(className, false, lpparam.classLoader)
            } catch (_: Throwable) {
                continue
            }
            for (method in runner.declaredMethods) {
                if (method.name == "loadScriptFromFile" || method.name == "loadScriptFromAssets") {
                    XposedBridge.hookMethod(method, hook)
                    hooked++
                }
            }
            log("Watching $className")
        }

        if (hooked == 0) {
            log("Didn't find Discord's script runner. This Discord version needs a Bloom update.")
            toastLater("Bloom couldn't start on this Discord version")
        }
    }

    /** Runs Bloom's bundle on [delegate], once per JavaScript engine. */
    private fun injectInto(delegate: Any) {
        synchronized(started) {
            if (!started.add(delegate)) return
        }
        val bundle = prepareBundle()
        if (bundle == null) {
            log("Bloom's bundle is missing from the loader")
            toastLater("Bloom is missing its files. Reinstall Bloom.")
            return
        }
        val runFile = findRunFile(delegate.javaClass)
        if (runFile == null) {
            log("Found the script runner but not loadScriptFromFile on ${delegate.javaClass.name}")
            return
        }
        // Our call goes through the same hook, but `started` already holds this engine, so it passes straight through.
        runFile.invoke(delegate, bundle.absolutePath, bundle.absolutePath, true)
        log("Bloom bundle started (${bundle.length()} bytes)")
        toastLater("Bloom loaded")
    }

    private fun findRunFile(start: Class<*>): Method? {
        var cls: Class<*>? = start
        while (cls != null) {
            for (m in cls.declaredMethods) {
                val p = m.parameterTypes
                if (m.name == "loadScriptFromFile" && p.size == 3 &&
                    p[0] == String::class.java && p[1] == String::class.java &&
                    (p[2] == java.lang.Boolean.TYPE || p[2] == java.lang.Boolean::class.java)
                ) {
                    m.isAccessible = true
                    return m
                }
            }
            cls = cls.superclass
        }
        return null
    }

    /** Copies bloom.js out of the loader APK into Discord's cache so React Native can run it as a file. */
    private fun prepareBundle(): File? {
        val app = currentApplication() ?: return null
        val out = File(app.cacheDir, "bloom/bloom.js")
        val bytes = readBundleFromModule() ?: return if (out.exists()) out else null
        out.parentFile?.mkdirs()
        if (!out.exists() || out.length() != bytes.size.toLong() || !out.readBytes().contentEquals(bytes)) {
            out.writeBytes(bytes)
        }
        return out
    }

    private fun readBundleFromModule(): ByteArray? {
        modulePath?.let { path ->
            try {
                val fromApk: ByteArray? = ZipFile(path).use { zip ->
                    zip.getEntry(BUNDLE_ENTRY)?.let { entry -> zip.getInputStream(entry).use { it.readBytes() } }
                }
                if (fromApk != null) return fromApk
            } catch (t: Throwable) {
                log("Couldn't read the loader APK at $path", t)
            }
        }
        // Fallback for setups that don't pass the module path.
        return try {
            BloomLoader::class.java.classLoader?.getResourceAsStream(BUNDLE_ENTRY)?.use { it.readBytes() }
        } catch (_: Throwable) {
            null
        }
    }

    private fun currentApplication(): Application? = try {
        Class.forName("android.app.ActivityThread")
            .getMethod("currentApplication")
            .invoke(null) as? Application
    } catch (_: Throwable) {
        null
    }

    private fun toastLater(text: String) {
        Handler(Looper.getMainLooper()).postDelayed({
            val app = currentApplication() ?: return@postDelayed
            try {
                Toast.makeText(app, text, Toast.LENGTH_SHORT).show()
            } catch (_: Throwable) {
            }
        }, 1500)
    }

    companion object {
        private const val DISCORD_PACKAGE = "com.discord"
        private const val BUNDLE_ENTRY = "assets/bloom.js"
        private const val TAG = "Bloom"

        /** React Native classes that run a JavaScript bundle. Old setup first, new ("bridgeless") setup second. */
        private val SCRIPT_RUNNERS = listOf(
            "com.facebook.react.bridge.CatalystInstanceImpl",
            "com.facebook.react.runtime.ReactInstance",
        )

        @Volatile
        private var modulePath: String? = null

        private val started: MutableSet<Any> = Collections.newSetFromMap(WeakHashMap())

        private fun log(text: String, t: Throwable? = null) {
            val line = "[Bloom] $text"
            try {
                XposedBridge.log(line)
                if (t != null) XposedBridge.log(t)
            } catch (_: Throwable) {
            }
            if (t != null) Log.w(TAG, text, t) else Log.i(TAG, text)
        }
    }
}
