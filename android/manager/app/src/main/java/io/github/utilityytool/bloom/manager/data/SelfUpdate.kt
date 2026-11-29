package io.github.utilityytool.bloom.manager.data

import android.content.Context
import android.os.Build
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/** A newer Bloom Manager waiting on GitHub. */
data class ManagerUpdate(val versionCode: Long, val versionName: String, val size: Long)

private const val BASE = "https://github.com/UtilityyTool/Bloom/releases/download/test-build"

private fun open(url: String): HttpURLConnection =
    (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 10_000
        readTimeout = 20_000
        instanceFollowRedirects = true
        setRequestProperty("User-Agent", "BloomManager")
    }

fun installedVersionCode(context: Context): Long {
    val info = context.packageManager.getPackageInfo(context.packageName, 0)
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else @Suppress("DEPRECATION") info.versionCode.toLong()
}

/**
 * Asks GitHub which Manager build is newest (the small manager.json that each test build
 * publishes). Returns it if it's newer than this one, otherwise null. Never throws: no internet
 * or a build being published right now just means "no update this time".
 * Call from a background thread.
 */
fun checkManagerUpdate(context: Context): ManagerUpdate? = runCatching {
    val conn = open("$BASE/manager.json")
    try {
        if (conn.responseCode != 200) return null
        val json = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
        val code = json.getLong("versionCode")
        if (code <= installedVersionCode(context)) return null
        ManagerUpdate(code, json.optString("versionName", "?"), json.optLong("size", -1))
    } finally {
        conn.disconnect()
    }
}.getOrNull()

/**
 * Downloads the new Manager APK into the app's cache, reporting progress from 0 to 1.
 * Call from a background thread. Throws with a plain message if it fails.
 */
fun downloadManager(context: Context, update: ManagerUpdate, onProgress: (Float) -> Unit): File {
    val dir = File(context.cacheDir, "updates").apply { mkdirs() }
    dir.listFiles()?.forEach { it.delete() }
    val file = File(dir, "bloom-manager-${update.versionCode}.apk")
    val conn = open("$BASE/bloom-manager.apk")
    try {
        if (conn.responseCode != 200) error("GitHub answered ${conn.responseCode}. Try again in a minute.")
        val total = conn.contentLengthLong.takeIf { it > 0 } ?: update.size
        var done = 0L
        conn.inputStream.use { input ->
            file.outputStream().use { out ->
                val buf = ByteArray(64 * 1024)
                while (true) {
                    val n = input.read(buf)
                    if (n < 0) break
                    out.write(buf, 0, n)
                    done += n
                    if (total > 0) onProgress((done.toFloat() / total).coerceIn(0f, 1f))
                }
            }
        }
        if (total > 0 && done != total) error("The download stopped early. Try again.")
    } finally {
        conn.disconnect()
    }
    return file
}
