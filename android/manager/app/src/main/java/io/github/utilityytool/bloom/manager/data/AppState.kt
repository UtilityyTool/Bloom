package io.github.utilityytool.bloom.manager.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import io.github.utilityytool.bloom.manager.ui.theme.ThemeMode
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** One line in the Recent list. [good] = green dot, otherwise grey. */
data class RecentEvent(val text: String, val time: Long, val good: Boolean)

/**
 * What the Manager app remembers. Each change saves to the phone right away, and the screens
 * update because these are Compose state.
 */
class AppState(context: Context) {
    private val prefs = context.getSharedPreferences("bloom", Context.MODE_PRIVATE)

    var themeMode by mutableStateOf(
        runCatching { ThemeMode.valueOf(prefs.getString("theme_mode", null) ?: "") }
            .getOrDefault(ThemeMode.DARK)
    )
        private set

    // Off by default: Bloom's own colours, as in the designs.
    var wallpaperColors by mutableStateOf(prefs.getBoolean("wallpaper_colors_v2", false))
        private set

    var recent by mutableStateOf(loadRecent())
        private set

    /** How Bloom goes onto the phone: built into Discord ("replace") or as a separate copy. */
    var installMode by mutableStateOf(prefs.getString("install_mode", "replace") ?: "replace")
        private set

    fun updateInstallMode(mode: String) {
        installMode = mode
        prefs.edit().putString("install_mode", mode).apply()
    }

    fun updateThemeMode(mode: ThemeMode) {
        themeMode = mode
        prefs.edit().putString("theme_mode", mode.name).apply()
    }

    fun updateWallpaperColors(on: Boolean) {
        wallpaperColors = on
        prefs.edit().putBoolean("wallpaper_colors_v2", on).apply()
    }

    fun log(text: String, good: Boolean = false) {
        // The same thing twice in a row shows once, with the newer time.
        val rest = if (recent.firstOrNull()?.text == text) recent.drop(1) else recent
        val next = (listOf(RecentEvent(text, System.currentTimeMillis(), good)) + rest).take(6)
        recent = next
        prefs.edit().putString("recent", next.joinToString("\n") { "${it.time}\t${if (it.good) 1 else 0}\t${it.text.replace("\n", " ")}" }).apply()
    }

    private fun loadRecent(): List<RecentEvent> =
        (prefs.getString("recent", null) ?: "").lines().mapNotNull { line ->
            val parts = line.split("\t", limit = 3)
            if (parts.size < 3) null else RecentEvent(parts[2], parts[0].toLongOrNull() ?: 0L, parts[1] == "1")
        }.filter { !it.text.startsWith("Install preview") } // test-build noise from 0.2.0
}

/** "Today", "Yesterday" or a short date like "Nov 28". */
fun whenText(time: Long): String {
    val day = 24 * 60 * 60 * 1000L
    val cal = java.util.Calendar.getInstance().apply {
        set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0)
        set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0)
    }
    val start = cal.timeInMillis
    return when {
        time >= start -> "Today"
        time >= start - day -> "Yesterday"
        else -> SimpleDateFormat("MMM d", Locale.getDefault()).format(Date(time))
    }
}
