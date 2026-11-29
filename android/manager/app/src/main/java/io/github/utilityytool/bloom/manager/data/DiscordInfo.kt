package io.github.utilityytool.bloom.manager.data

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.os.Build
import java.util.zip.ZipFile

/** What the Manager knows about Discord on this phone. */
data class DiscordState(
    /** Discord's version name (e.g. "353.11 - Stable"), or null if Discord isn't installed. */
    val version: String?,
    /** True when the installed Discord already has Bloom built in. */
    val hasBloom: Boolean,
)

const val DISCORD_PACKAGE = "com.discord"

/**
 * Looks at the installed Discord app. Whether Bloom is in it is read from the app's file list:
 * a Discord with Bloom carries Bloom's loader inside it. Only the list of file names is read.
 */
fun readDiscord(context: Context): DiscordState {
    val pm = context.packageManager
    val info = try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pm.getPackageInfo(DISCORD_PACKAGE, PackageManager.PackageInfoFlags.of(0))
        } else {
            @Suppress("DEPRECATION")
            pm.getPackageInfo(DISCORD_PACKAGE, 0)
        }
    } catch (e: PackageManager.NameNotFoundException) {
        return DiscordState(null, false)
    }
    val version = info.versionName?.substringBefore(" ") ?: "?"
    return DiscordState(version, hasBloom(info.applicationInfo))
}

private fun hasBloom(app: ApplicationInfo?): Boolean {
    val path = app?.sourceDir ?: return false
    return runCatching {
        ZipFile(path).use { zip ->
            zip.entries().asSequence().any { e ->
                val n = e.name.lowercase()
                // Bloom's loader, embedded by the patcher (today LSPatch, soon Bloom Manager).
                (n.startsWith("assets/lspatch/") && n.contains("bloom")) || n.startsWith("assets/bloom/")
            }
        }
    }.getOrDefault(false)
}

/** Opens Discord. Returns false if it couldn't. */
fun openDiscord(context: Context): Boolean {
    val intent = context.packageManager.getLaunchIntentForPackage(DISCORD_PACKAGE) ?: return false
    return runCatching { context.startActivity(intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
}
