package io.github.utilityytool.bloom.manager.install

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.widget.Toast
import java.io.File

/**
 * Installs APK files with Android's own installer (PackageInstaller). Android always shows its
 * confirmation screen; Bloom never installs anything silently. Used for Manager updates now, and
 * for installing Discord with Bloom next.
 */
object ApkInstaller {
    /** Android needs the user to allow "install unknown apps" for the Manager once. */
    fun canInstall(context: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()

    /** Opens the system page where the user allows the Manager to install apps. */
    fun openInstallPermission(context: Context) {
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
        } else {
            Intent(Settings.ACTION_SECURITY_SETTINGS)
        }
        runCatching { context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }

    /** Hands [apk] to Android's installer. Android then asks the user to confirm. */
    fun install(context: Context, apk: File) = installAll(context, listOf(apk))

    /**
     * Hands a whole app (its base APK plus any split APKs) to Android's installer as one install.
     * Android then asks the user to confirm.
     */
    fun installAll(context: Context, apks: List<File>) {
        val installer = context.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_REQUIRED)
        }
        params.setSize(apks.sumOf { it.length() })
        val id = installer.createSession(params)
        installer.openSession(id).use { session ->
            apks.forEachIndexed { i, apk ->
                session.openWrite("$i-${apk.name}", 0, apk.length()).use { out ->
                    apk.inputStream().use { it.copyTo(out) }
                    session.fsync(out)
                }
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
            val pending = PendingIntent.getBroadcast(
                context, id,
                Intent(context, InstallResultReceiver::class.java).setPackage(context.packageName),
                flags,
            )
            session.commit(pending.intentSender)
        }
    }
}

/** Android reports back here: show its confirm screen, or say what went wrong. */
class InstallResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                else intent.getParcelableExtra(Intent.EXTRA_INTENT)
                confirm?.let { runCatching { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } }
            }
            PackageInstaller.STATUS_SUCCESS -> InstallEvents.emit(InstallEvents.Result.Success)
            PackageInstaller.STATUS_FAILURE_ABORTED -> {
                InstallEvents.emit(InstallEvents.Result.Cancelled)
                Toast.makeText(context, "Install cancelled.", Toast.LENGTH_SHORT).show()
            }
            else -> {
                val msg = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "unknown reason"
                InstallEvents.emit(InstallEvents.Result.Failed(msg))
                Toast.makeText(context, "Couldn't install: $msg", Toast.LENGTH_LONG).show()
            }
        }
    }
}

/** Lets the install screen hear how Android's installer finished. */
object InstallEvents {
    sealed interface Result {
        data object Success : Result
        data object Cancelled : Result
        data class Failed(val message: String) : Result
    }

    @Volatile var listener: ((Result) -> Unit)? = null

    fun emit(r: Result) {
        android.os.Handler(android.os.Looper.getMainLooper()).post { listener?.invoke(r) }
    }
}
