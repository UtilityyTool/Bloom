package io.github.utilityytool.bloom.loader

import android.app.Activity
import android.app.Application
import android.content.ComponentCallbacks2
import android.content.Context
import android.media.AudioManager
import android.os.Bundle
import android.os.Debug
import android.os.Handler
import android.os.HandlerThread
import android.util.Log

/**
 * The Speed features that need Android itself, running inside Discord's app:
 *
 *  - Whole-app memory: while Bloom's menu is open, reads Discord's real memory use from Android
 *    every 3 seconds (everything: code, images, graphics) and sends it to Bloom's menu.
 *  - Lighter in the background: 10 seconds after Discord leaves the screen, asks Discord's image
 *    caches and Android's memory clean-up to let go of what isn't needed while you're away.
 *  - Memory guard: while Discord is in the background, checks its memory once a minute. If it's
 *    over your limit and you're not in a call, reloads Discord's screens to start fresh.
 *
 * Settings come from Bloom (inside Discord) as commands and are saved here, so they apply from
 * the moment Discord starts. Everything is wrapped so a failure only turns that feature off.
 */
internal object SpeedService {
    private const val TAG = "Bloom"
    private var app: Application? = null
    private val worker by lazy { HandlerThread("bloom-speed").apply { start() } }
    private val handler by lazy { Handler(worker.looper) }
    private var visible = 0
    private var memWanted = false
    private var guardedThisTrip = false
    private var lastLighter = ""
    private var lastFreed = 0L
    private var lastLighterAt = 0L
    private var lastGuard = ""
    private var emit: ((String, String) -> Unit)? = null

    /** The newest memory reading as JSON, handed to Bloom when it asks (see BloomLoader's constants hook). */
    @Volatile
    var latestJson: String = ""
        private set

    private val prefs get() = app?.getSharedPreferences("bloom_speed", Context.MODE_PRIVATE)

    fun start(application: Application, emitter: (String, String) -> Unit) {
        if (app != null) {
            emit = emitter
            return
        }
        app = application
        emit = emitter
        application.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
            override fun onActivityStarted(a: Activity) {
                visible++
                if (visible == 1) onForeground()
            }
            override fun onActivityStopped(a: Activity) {
                visible = (visible - 1).coerceAtLeast(0)
                if (visible == 0) onBackground()
            }
            override fun onActivityCreated(a: Activity, b: Bundle?) = Unit
            override fun onActivityResumed(a: Activity) = Unit
            override fun onActivityPaused(a: Activity) = Unit
            override fun onActivitySaveInstanceState(a: Activity, b: Bundle) = Unit
            override fun onActivityDestroyed(a: Activity) = Unit
        })
        visible = 1 // Discord is on screen when Bloom starts
    }

    /** "mem-on", "mem-off", "set:background=1", "set:guard=0", "set:limit=750". */
    fun command(cmd: String): Boolean {
        when {
            cmd == "mem-on" -> {
                memWanted = true
                handler.removeCallbacks(memTick)
                handler.post(memTick)
            }
            cmd == "mem-off" -> {
                memWanted = false
                handler.removeCallbacks(memTick)
            }
            cmd == "lighten-now" -> handler.post { lightenNow(onScreen = true) }
            cmd.startsWith("set:") -> {
                val (k, v) = cmd.removePrefix("set:").split("=", limit = 2).let { it[0] to it.getOrElse(1) { "" } }
                prefs?.edit()?.putString(k, v)?.apply()
            }
            else -> return false
        }
        return true
    }

    private fun on(key: String) = prefs?.getString(key, "0") == "1"
    private fun limitMb() = prefs?.getString("limit", "750")?.toIntOrNull() ?: 750

    // ---- Memory reading ----

    private val memTick = object : Runnable {
        override fun run() {
            if (!memWanted) return
            sendMemory()
            handler.postDelayed(this, 3000)
        }
    }

    private fun readMemory(): Debug.MemoryInfo? = try {
        Debug.MemoryInfo().also { Debug.getMemoryInfo(it) }
    } catch (t: Throwable) {
        null
    }

    private fun sendMemory() {
        val m = readMemory() ?: return
        fun stat(name: String) = (m.getMemoryStat(name)?.toLongOrNull() ?: 0L) / 1024
        val json = "{\"total\":${m.totalPss / 1024},\"java\":${stat("summary.java-heap")},\"native\":${stat("summary.native-heap")}," +
            "\"graphics\":${stat("summary.graphics")},\"code\":${stat("summary.code")},\"stack\":${stat("summary.stack")}," +
            "\"other\":${stat("summary.private-other")},\"system\":${stat("summary.system")},\"swap\":${stat("summary.total-swap")}," +
            "\"lighter\":\"$lastLighter\",\"lighterFreed\":$lastFreed,\"lighterAt\":$lastLighterAt,\"guard\":\"$lastGuard\"}"
        latestJson = json
        try {
            emit?.invoke("bloomMemory", json)
        } catch (t: Throwable) {
            Log.i(TAG, "Couldn't send memory: ${t.message}")
        }
    }

    // ---- Background ----

    private val lighten = Runnable { if (visible == 0 && on("background")) lightenNow(onScreen = false) }
    private val guardTick = object : Runnable {
        override fun run() {
            if (visible != 0) return
            checkGuard()
            handler.postDelayed(this, 60_000)
        }
    }

    private fun onBackground() {
        guardedThisTrip = false
        handler.postDelayed(lighten, 10_000)
        handler.postDelayed(guardTick, 60_000)
    }

    private fun onForeground() {
        handler.removeCallbacks(lighten)
        handler.removeCallbacks(guardTick)
    }

    /**
     * Lets go of memory Discord can rebuild later. [onScreen] = the user tapped "Free up memory now"
     * while using Discord, so only caches go (nothing on screen disappears); in the background the
     * clean-up goes further.
     */
    private fun lightenNow(onScreen: Boolean) {
        val a = app ?: return
        val done = mutableListOf<String>()
        val before = readMemory()?.totalPss ?: 0
        Handler(a.mainLooper).post {
            // Android's own clean-up signal: Discord and its libraries free caches when they get it.
            try {
                a.onTrimMemory(if (onScreen) ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW else ComponentCallbacks2.TRIM_MEMORY_COMPLETE)
                done += "trim"
            } catch (_: Throwable) {
            }
            // React Native's image cache (Fresco), if Discord uses it: decoded pictures in memory.
            try {
                val fresco = Class.forName("com.facebook.drawee.backends.pipeline.Fresco", false, a.classLoader)
                val pipeline = fresco.getMethod("getImagePipeline").invoke(null)
                pipeline?.javaClass?.getMethod("clearMemoryCaches")?.invoke(pipeline)
                done += "images"
            } catch (_: Throwable) {
            }
            handler.postDelayed({
                Runtime.getRuntime().gc()
                Runtime.getRuntime().runFinalization()
                Runtime.getRuntime().gc()
                handler.postDelayed({
                    val after = readMemory()?.totalPss ?: 0
                    lastFreed = ((before - after) / 1024L).coerceAtLeast(0L)
                    lastLighter = "${done.joinToString("+")} freed $lastFreed MB"
                    lastLighterAt = System.currentTimeMillis()
                    Log.i(TAG, "Lighter: $lastLighter")
                    sendMemory()
                }, 1500)
            }, 500)
        }
    }

    /** Memory guard: reloads Discord's screens if it's over the limit while away, never during a call. */
    private fun checkGuard() {
        if (!on("guard") || guardedThisTrip) return
        val a = app ?: return
        val mb = (readMemory()?.totalPss ?: 0) / 1024
        if (mb <= limitMb()) return
        val audio = a.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val inCall = audio?.mode == AudioManager.MODE_IN_COMMUNICATION || audio?.mode == AudioManager.MODE_IN_CALL
        if (inCall) {
            lastGuard = "skipped: in a call ($mb MB)"
            return
        }
        guardedThisTrip = true
        lastGuard = "refreshed at $mb MB"
        Log.i(TAG, "Memory guard: $lastGuard")
        Handler(a.mainLooper).post { BloomLoader.reloadFromService("Bloom memory guard") }
    }
}
