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
        instance = this
        log("Discord is starting (${lpparam.processName})")

        val bloomDir = File(lpparam.appInfo.dataDir, "cache/bloom")
        // Updates are now the user's choice: Bloom (in Discord) shows "Bloom has an update", and
        // "Update now" sends the loader a command (see listenForCommands). Nothing downloads silently.
        listenForCommands(lpparam.classLoader, bloomDir)

        // Safe mode: if Discord keeps crashing with Bloom, stay out of the way this time.
        val health = Health(bloomDir, Health.LOADER_VERSION + ":" + RemoteBundle(bloomDir).fingerprint())
        if (!health.beginLaunch()) {
            val details = health.lastCrashDetails()
            log("Safe mode: Bloom is off after repeated crashes. Last crash: $details")
            Handler(Looper.getMainLooper()).postDelayed({
                val copied = copyToClipboard("Bloom ${Health.LOADER_VERSION} crash details:\n$details")
                val tail = if (copied) "Crash details copied. Paste them to Claude." else details.take(160)
                toastLater("Bloom turned itself off after Discord crashed. $tail", long = true, delay = 0)
            }, 3000)
            return
        }
        // If Discord is still running after a while, this launch counts as healthy.
        Handler(Looper.getMainLooper()).postDelayed({ health.markHealthy() }, HEALTHY_AFTER_MS)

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
        val report = StringBuilder()
        for (className in SCRIPT_RUNNERS) {
            val short = className.substringAfterLast('.')
            val runner = try {
                Class.forName(className, false, lpparam.classLoader)
            } catch (_: Throwable) {
                report.append("$short: missing. ")
                continue
            }
            var here = 0
            for (method in runner.declaredMethods) {
                if (RUN_METHOD.matches(method.name)) {
                    try {
                        XposedBridge.hookMethod(method, hook)
                        here++
                    } catch (t: Throwable) {
                        log("Couldn't watch $short.${method.name}", t)
                    }
                }
            }
            hooked += here
            if (here > 0) {
                report.append("$short: watching $here. ")
            } else {
                val names = runner.declaredMethods.map { it.name }.filter { it.contains("load", ignoreCase = true) }.distinct().take(6)
                report.append("$short: found, no match ${names}. ")
            }
        }
        lastReport = report.toString().trim()
        log(lastReport)

        if (hooked == 0) {
            toastLater("Bloom couldn't start on this Discord version. $lastReport", long = true)
        } else {
            // If Discord never runs its script through what we watch, say so instead of failing silently.
            Handler(Looper.getMainLooper()).postDelayed({
                if (!injectedOnce) toastLater("Bloom waited, but Discord's script never passed by. $lastReport", long = true, delay = 0)
            }, 20_000)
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
            toastLater("Bloom is missing its files. Reinstall Bloom.", long = true)
            return
        }
        val runFile = findRunFile(delegate.javaClass)
        val script = withEnvironment(bundle) ?: bundle
        if (runFile == null) {
            log("Found the script runner but not loadScriptFromFile on ${delegate.javaClass.name}")
            return
        }
        // Our call goes through the same hook, but `started` already holds this engine, so it passes straight through.
        if (runFile.parameterTypes.size == 3) {
            runFile.invoke(delegate, script.absolutePath, script.absolutePath, true)
        } else {
            runFile.invoke(delegate, script.absolutePath, script.absolutePath)
        }
        injectedOnce = true
        currentApplication()?.let { app -> SpeedService.start(app) { name, data -> emitToJs(name, data) } }
        currentApplication()?.let { Health(File(it.cacheDir, "bloom"), "").recordCrashes() }
        log("Bloom bundle started (${bundle.length()} bytes)")
        toastLater("Bloom loaded")
    }

    /** Finds the "run a script file" method: loadScriptFromFile (old setup) or loadJSBundleFromFile (new setup). */
    private fun findRunFile(start: Class<*>): Method? {
        var cls: Class<*>? = start
        while (cls != null) {
            for (m in cls.declaredMethods) {
                val p = m.parameterTypes
                val nameOk = m.name == "loadScriptFromFile" || m.name == "loadJSBundleFromFile"
                val firstTwo = p.size >= 2 && p[0] == String::class.java && p[1] == String::class.java
                val shape = p.size == 2 || (p.size == 3 && (p[2] == java.lang.Boolean.TYPE || p[2] == java.lang.Boolean::class.java))
                if (nameOk && firstTwo && shape) {
                    m.isAccessible = true
                    return m
                }
            }
            cls = cls.superclass
        }
        return null
    }

    /**
     * The bundle file to run: whichever is newer of the one built into the loader and the one
     * downloaded by "Update now", so repairing with a newer Bloom Manager also brings a newer Bloom.
     */
    private fun prepareBundle(): File? {
        val app = currentApplication() ?: return null
        val dir = File(app.cacheDir, "bloom")
        val out = File(dir, "bloom.js")
        val bytes = readBundleFromModule()
        if (bytes != null) {
            out.parentFile?.mkdirs()
            if (!out.exists() || out.length() != bytes.size.toLong() || !out.readBytes().contentEquals(bytes)) out.writeBytes(bytes)
        }
        val remote = RemoteBundle(dir).usable()
        val builtIn = if (out.exists()) out else null
        val pick = when {
            remote == null -> builtIn
            builtIn == null -> remote
            newer(versionOf(remote), versionOf(builtIn)) -> remote
            else -> builtIn
        }
        log("Bundle: ${pick?.name} (built-in ${builtIn?.let { versionOf(it) }}, downloaded ${remote?.let { versionOf(it) }})")
        bundleSource = if (pick == remote) "downloaded" else "built-in"
        return pick
    }

    /**
     * Writes run.js: a first line telling Bloom what this loader can do (globalThis.__bloomEnv),
     * then the bundle itself. Returns null (and the plain bundle is run) if writing fails.
     */
    private fun withEnvironment(bundle: File): File? = try {
        val env = "globalThis.__bloomEnv={loader:\"${Health.LOADER_VERSION}\",commands:[\"update\",\"reload\",\"mem\",\"set\",\"lighten\"],bundle:\"$bundleSource\"};"
        val run = File(bundle.parentFile, "run.js")
        run.outputStream().use { o ->
            o.write("${RemoteBundle.MARKER}\n$env\n".toByteArray())
            bundle.inputStream().use { it.copyTo(o) }
        }
        run
    } catch (t: Throwable) {
        log("Couldn't add the environment line", t)
        null
    }

    // ---- Commands from Bloom (inside Discord) ----
    //
    // Bloom's JavaScript can't reach the loader directly, so it sends a short message through
    // Android's toast feature, starting with an invisible \u0001 and "bloom:". The loader catches
    // those messages (they are never shown) and acts on them:
    //   bloom:update  download the newest Bloom, then reload Discord's screens with it
    //   bloom:reload  reload Discord's screens
    // Every other toast passes through untouched.

    private fun listenForCommands(loader: ClassLoader, dir: File) {
        try {
            val toast = Class.forName("com.facebook.react.modules.toast.ToastModule", false, loader)
            val hook = object : XC_MethodHook() {
                override fun beforeHookedMethod(param: MethodHookParam) {
                    val text = param.args.firstOrNull() as? String ?: return
                    if (!text.startsWith(COMMAND_PREFIX)) return
                    param.result = null // never shown
                    handleCommand(text.removePrefix(COMMAND_PREFIX), dir)
                }
            }
            var n = 0
            for (m in toast.declaredMethods) {
                if (m.name.startsWith("show") && m.parameterTypes.firstOrNull() == String::class.java) {
                    XposedBridge.hookMethod(m, hook)
                    n++
                }
            }
            // The way back: Bloom reads the toast feature's constants, and the loader adds its
            // newest readings to them under "bloom". Reading constants is instant for Bloom.
            val answer = object : XC_MethodHook() {
                override fun afterHookedMethod(param: MethodHookParam) {
                    val base = param.result as? Map<*, *> ?: return
                    val out = HashMap<String, Any?>()
                    for ((k, v) in base) if (k is String) out[k] = v
                    out["bloom"] = SpeedService.latestJson
                    out["bloomLoader"] = Health.LOADER_VERSION
                    param.result = out
                }
            }
            var c = 0
            var cls: Class<*>? = toast
            while (cls != null && cls != Any::class.java) {
                for (m in cls.declaredMethods) {
                    if ((m.name == "getTypedExportedConstants" || m.name == "getConstants") && m.parameterTypes.isEmpty() && Map::class.java.isAssignableFrom(m.returnType)) {
                        try {
                            XposedBridge.hookMethod(m, answer)
                            c++
                        } catch (_: Throwable) {
                        }
                    }
                }
                cls = cls.superclass
            }
            log("Answering through constants ($c)")
            log("Listening for Bloom commands ($n)")
        } catch (t: Throwable) {
            log("Couldn't listen for Bloom commands", t)
        }
    }

    private fun handleCommand(cmd: String, dir: File) {
        log("Command: $cmd")
        when (cmd) {
            "update" -> Thread({
                val ok = RemoteBundle(dir).downloadNow()
                Handler(Looper.getMainLooper()).post {
                    if (ok) reloadDiscord("Bloom updated")
                    else toastLater("Bloom couldn't download the update. Check your internet and try again.", long = true, delay = 0)
                }
            }, "bloom-update").apply { isDaemon = true }.start()
            "reload" -> Handler(Looper.getMainLooper()).post { reloadDiscord("Bloom reload") }
            else -> if (!SpeedService.command(cmd)) log("Unknown command: $cmd")
        }
    }

    /** Sends an event to Bloom's JavaScript (it listens with DeviceEventEmitter). */
    private fun emitToJs(name: String, data: String) {
        val app = currentApplication() ?: return
        val ctx = runCatching {
            val host = app.javaClass.getMethod("getReactHost").invoke(app)
            host?.javaClass?.getMethod("getCurrentReactContext")?.invoke(host)
        }.getOrNull() ?: runCatching {
            val rnHost = app.javaClass.getMethod("getReactNativeHost").invoke(app)
            val manager = rnHost?.javaClass?.getMethod("getReactInstanceManager")?.invoke(rnHost)
            manager?.javaClass?.getMethod("getCurrentReactContext")?.invoke(manager)
        }.getOrNull() ?: return
        val emit = generateSequence(ctx.javaClass as Class<*>?) { it.superclass }
            .flatMap { it.declaredMethods.asSequence() }
            .firstOrNull { it.name == "emitDeviceEvent" && it.parameterTypes.size == 2 && it.parameterTypes[0] == String::class.java }
            ?: return
        emit.isAccessible = true
        emit.invoke(ctx, name, data)
    }

    /**
     * Reloads Discord's screens (its JavaScript) without closing the app, so the new Bloom runs.
     * Falls back to asking the user to reopen Discord.
     */
    fun reloadDiscord(reason: String) {
        val app = currentApplication()
        val done = app != null && (
            runCatching {
                val host = app.javaClass.getMethod("getReactHost").invoke(app) ?: error("no host")
                host.javaClass.getMethod("reload", String::class.java).invoke(host, reason)
                true
            }.getOrElse { false } ||
                runCatching {
                    val rnHost = app.javaClass.getMethod("getReactNativeHost").invoke(app) ?: error("no host")
                    val manager = rnHost.javaClass.getMethod("getReactInstanceManager").invoke(rnHost) ?: error("no manager")
                    manager.javaClass.getMethod("recreateReactContextInBackground").invoke(manager)
                    true
                }.getOrElse { false }
            )
        val isUpdate = reason == "Bloom updated"
        if (done) {
            if (isUpdate) toastLater("Bloom updated", delay = 300)
        } else if (isUpdate) {
            toastLater("Bloom updated. Close and reopen Discord to finish.", long = true, delay = 0)
        }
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

    private fun copyToClipboard(text: String): Boolean = try {
        val app = currentApplication()
        val clipboard = app?.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as? android.content.ClipboardManager
        if (clipboard == null) {
            false
        } else {
            clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Bloom crash details", text))
            true
        }
    } catch (_: Throwable) {
        false
    }

    private fun toastLater(text: String, long: Boolean = false, delay: Long = 1500) {
        Handler(Looper.getMainLooper()).postDelayed({
            val app = currentApplication() ?: return@postDelayed
            try {
                Toast.makeText(app, text, if (long) Toast.LENGTH_LONG else Toast.LENGTH_SHORT).show()
            } catch (_: Throwable) {
            }
        }, delay)
    }

    companion object {
        private const val DISCORD_PACKAGE = "com.discord"
        private const val BUNDLE_ENTRY = "assets/bloom.js"
        private const val TAG = "Bloom"
        private const val HEALTHY_AFTER_MS = 20_000L

        /**
         * React Native classes that run a JavaScript bundle. Old setup first, new ("bridgeless") setup second.
         * Their names can't be scrambled: React Native's C++ side looks them up by name.
         */
        private val SCRIPT_RUNNERS = listOf(
            "com.facebook.react.bridge.CatalystInstanceImpl",
            "com.facebook.react.runtime.ReactInstance",
        )

        /** Old setup: loadScriptFromFile/Assets. New setup: loadJSBundleFromFile/Assets. */
        private val RUN_METHOD = Regex("load(Script|JSBundle)From(File|Assets)")

        @Volatile
        private var modulePath: String? = null

        @Volatile
        private var injectedOnce = false

        @Volatile
        private var lastReport = ""

        @Volatile
        private var bundleSource = "built-in"

        private const val COMMAND_PREFIX = "\u0001bloom:"

        @Volatile
        private var instance: BloomLoader? = null

        /** For the memory guard: reload Discord's screens. */
        fun reloadFromService(reason: String) {
            instance?.reloadDiscord(reason)
        }

        /** The VERSION = "x.y.z" line inside a bundle file. */
        fun versionOf(f: File): String = try {
            val head = f.readText()
            Regex("VERSION = \"([0-9.]+)\"").find(head)?.groupValues?.get(1) ?: "0"
        } catch (_: Throwable) {
            "0"
        }

        fun newer(a: String, b: String): Boolean {
            val pa = a.split(".").map { it.toIntOrNull() ?: 0 }
            val pb = b.split(".").map { it.toIntOrNull() ?: 0 }
            for (i in 0 until maxOf(pa.size, pb.size)) {
                val x = pa.getOrElse(i) { 0 }
                val y = pb.getOrElse(i) { 0 }
                if (x != y) return x > y
            }
            return false
        }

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

/**
 * Remembers whether recent launches with Bloom crashed, so Bloom can switch itself off
 * instead of trapping someone in a crash loop. Resets whenever the loader is updated.
 */
private class Health(private val dir: File, private val buildId: String) {
    private val strikesFile = File(dir, "strikes")
    private val crashFile = File(dir, "last-crash.txt")

    /** Returns false if Bloom should stay off for this launch. */
    fun beginLaunch(): Boolean = try {
        dir.mkdirs()
        val (version, strikes) = read()
        val current = if (version == buildId) strikes else 0
        if (current >= MAX_STRIKES) {
            false
        } else {
            strikesFile.writeText("$buildId|${current + 1}")
            true
        }
    } catch (_: Throwable) {
        true
    }

    fun markHealthy() {
        try {
            strikesFile.writeText("$buildId|0")
        } catch (_: Throwable) {
        }
    }

    /** Wraps Discord's crash handler so the reason for a crash is saved for the safe-mode message. */
    fun recordCrashes() {
        try {
            val previous = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler { thread, error ->
                try {
                    dir.mkdirs()
                    crashFile.writeText(describe(error))
                } catch (_: Throwable) {
                }
                previous?.uncaughtException(thread, error)
            }
        } catch (_: Throwable) {
        }
    }

    fun lastCrashDetails(): String = try {
        if (crashFile.exists()) crashFile.readText() else "No crash details were saved."
    } catch (_: Throwable) {
        "Couldn't read the crash details."
    }

    private fun read(): Pair<String, Int> = try {
        val text = strikesFile.readText().trim()
        val cut = text.lastIndexOf('|')
        if (cut < 0) Pair("", 0) else Pair(text.substring(0, cut), text.substring(cut + 1).toIntOrNull() ?: 0)
    } catch (_: Throwable) {
        Pair("", 0)
    }

    private fun describe(error: Throwable): String {
        // The deepest cause usually holds the JavaScript error message.
        var root: Throwable = error
        while (root.cause != null && root.cause !== root) root = root.cause!!
        val message = (root.message ?: error.message ?: "").lineSequence().take(14).joinToString("\n")
        return "${root.javaClass.simpleName}: $message".take(2500)
    }

    companion object {
        const val LOADER_VERSION = "0.5.2"
        const val MAX_STRIKES = 3
    }
}


/**
 * Test builds only: keeps a copy of the newest bundle from the repo's "Test build" release.
 * A download only counts if it starts with Bloom's bundle marker, so an error page is never run.
 * Public releases will replace this with signed updates.
 */
private class RemoteBundle(private val dir: File) {
    private val file = File(dir, "remote.js")

    fun usable(): File? = try {
        if (file.exists() && file.length() in 64..MAX_BYTES && startsWithMarker(file.readBytes())) file else null
    } catch (_: Throwable) {
        null
    }

    /** Changes when the downloaded bundle's content changes; resets safe mode for a new bundle. */
    fun fingerprint(): String = try {
        val f = usable() ?: return "embedded"
        val crc = java.util.zip.CRC32()
        crc.update(f.readBytes())
        java.lang.Long.toHexString(crc.value)
    } catch (_: Throwable) {
        "embedded"
    }

    /** Downloads the newest bundle right now. Returns true if a valid one was saved. Blocking. */
    fun downloadNow(): Boolean = try {
        dir.mkdirs()
        val conn = java.net.URL(URL).openConnection() as java.net.HttpURLConnection
        conn.connectTimeout = 10_000
        conn.readTimeout = 20_000
        conn.instanceFollowRedirects = true
        conn.setRequestProperty("Cache-Control", "no-cache")
        try {
            if (conn.responseCode != 200) {
                false
            } else {
                val bytes = conn.inputStream.use { it.readBytes() }
                if (bytes.size in 64..MAX_BYTES && startsWithMarker(bytes)) {
                    val tmp = File(dir, "remote.js.tmp")
                    tmp.writeBytes(bytes)
                    tmp.renameTo(file)
                } else {
                    false
                }
            }
        } finally {
            conn.disconnect()
        }
    } catch (t: Throwable) {
        android.util.Log.i("Bloom", "Couldn't download the update: ${t.message}")
        false
    }

    private fun startsWithMarker(bytes: ByteArray): Boolean {
        val head = String(bytes, 0, minOf(bytes.size, MARKER.length), Charsets.UTF_8)
        return head == MARKER
    }

    companion object {
        const val URL = "https://github.com/UtilityyTool/Bloom/releases/download/test-build/bloom.js"
        const val MARKER = "// bloom-bundle"
        const val MAX_BYTES = 4L * 1024 * 1024
    }
}
