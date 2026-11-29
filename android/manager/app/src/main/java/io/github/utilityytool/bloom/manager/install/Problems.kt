package io.github.utilityytool.bloom.manager.install

/**
 * Turns what went wrong into two short, plain sentences: what happened and what to do.
 * The raw technical message stays available under "Copy details".
 */
data class Problem(val what: String, val fix: String)

fun explain(raw: String?): Problem {
    val m = (raw ?: "").lowercase()
    return when {
        "no space" in m || "enospc" in m || "insufficient_storage" in m || "not enough space" in m ->
            Problem("Your phone ran out of space.", "Free up about 500 MB, then try again.")
        "namenotfound" in m || "com.discord" in m && "not found" in m ->
            Problem("Discord isn't installed.", "Install Discord from the Play Store, then try again.")
        "failed to read zip" in m || "zip" in m && ("corrupt" in m || "invalid" in m || "read" in m) ->
            Problem("Part of your Discord app couldn't be read.", "Try again. If it keeps happening, reinstall Discord from the Play Store first.")
        "update_incompatible" in m || "signatures do not match" in m || "conflict" in m ->
            Problem("Your Discord is signed differently from Bloom's.", "Remove Discord first (Bloom Manager offers this), then try again.")
        "version_downgrade" in m ->
            Problem("Your Discord is newer than the one Bloom tried to install.", "Tap Try again so Bloom uses your current Discord.")
        "cancel" in m || "aborted" in m ->
            Problem("The install was cancelled.", "Tap Try again, then tap Install or Update on Android's screen.")
        "blocked" in m || "policy" in m ->
            Problem("Android blocked the install.", "Check that Bloom Manager is allowed to install apps, then try again.")
        "timeout" in m || "unable to resolve host" in m || "network" in m ->
            Problem("Bloom couldn't reach the internet.", "Check your connection, then try again.")
        else ->
            Problem("Something went wrong while adding Bloom.", "Try again. If it happens again, tap Copy details and send them to us.")
    }
}
