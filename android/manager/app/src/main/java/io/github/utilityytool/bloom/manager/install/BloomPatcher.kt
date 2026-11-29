package io.github.utilityytool.bloom.manager.install

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import io.github.utilityytool.bloom.manager.data.DISCORD_PACKAGE
import org.lsposed.patch.ApkPatcher
import org.lsposed.patch.KeystoreSpec
import org.lsposed.patch.ManifestOverrides
import org.lsposed.patch.PatchSpec
import org.lsposed.patch.util.Logger
import java.io.File
import java.security.MessageDigest
import java.util.zip.ZipFile

/**
 * Builds Bloom into Discord, on the phone.
 *
 *  1. Copies the Discord app files already installed on this phone (no download).
 *     If that Discord already has Bloom, the untouched original kept inside it is used instead,
 *     so Bloom is never built in twice.
 *  2. Runs LSPatch's patching engine (open source, GPL-3.0) with Bloom's loader embedded.
 *  3. Signs the result with LSPatch's well-known test key, the same one the LSPatch app uses,
 *     so a Discord patched by LSPatch earlier updates in place.
 *
 * Returns the finished APK files, ready for [ApkInstaller.installAll].
 */
class BloomPatcher(private val context: Context) {

    /** Where the work happens; cleared at the start of every run. */
    private val work = File(context.cacheDir, "patch")
    val log = StringBuilder()

    fun run(onStep: (step: Int, progress: Float) -> Unit): List<File> {
        work.deleteRecursively()
        val input = File(work, "in").apply { mkdirs() }
        val output = File(work, "out").apply { mkdirs() }
        val modules = File(work, "module").apply { mkdirs() }

        // 1. Discord's own files.
        onStep(STEP_COPY, 0f)
        val app = context.packageManager.getApplicationInfo(DISCORD_PACKAGE, 0)
        val sources = listOf(app.sourceDir) + (app.splitSourceDirs?.toList() ?: emptyList())
        note("Discord files: ${sources.size}")
        sources.forEachIndexed { i, path ->
            val src = File(path)
            val name = if (i == 0) "base.apk" else src.name
            val dst = File(input, name)
            if (i == 0 && copyOriginalIfPatched(src, dst)) note("Using the original kept inside the patched Discord")
            else src.copyTo(dst, overwrite = true)
            onStep(STEP_COPY, (i + 1f) / sources.size)
        }

        // Bloom's loader and the signing key, from the Manager's own files.
        val loader = File(modules, "bloom-loader.apk")
        context.assets.open("bloom/bloom-loader.apk").use { i -> loader.outputStream().use { i.copyTo(it) } }
        val keystore = File(work, "key.bks")
        context.assets.open("patch-keystore.bks").use { i -> keystore.outputStream().use { i.copyTo(it) } }

        // 2 + 3. Patch and sign.
        onStep(STEP_PATCH, 0f)
        val apks = input.listFiles()!!.sortedBy { if (it.name == "base.apk") "" else it.name }
        val spec = PatchSpec.builder()
            .apks(apks)
            .outputDir(output)
            .useManager(false) // Bloom is built in ("integrated"), no LSPatch app needed afterwards
            .debuggable(false)
            .sigBypassLevel(2)
            .injectDex(false)
            .forceOverwrite(true)
            .verbose(false)
            .modules(listOf(loader))
            .keystore(KeystoreSpec.of(keystore, "123456", "key0", "123456"))
            .manifestOverrides(ManifestOverrides.builder().build())
            .build()
        val logger = object : Logger() {
            override fun d(msg: String) = Unit
            override fun i(msg: String) = note(msg)
            override fun e(msg: String) = note("ERROR: $msg")
            override fun stage(stage: Logger.Stage, index: Int, total: Int) {
                // Each APK goes through reading → … → writing; the writing (signing) part is the slow one.
                val within = when (stage) {
                    Logger.Stage.READING -> 0.05f
                    Logger.Stage.REWRITING, Logger.Stage.PACKING_SPLIT -> 0.2f
                    Logger.Stage.INJECTING, Logger.Stage.EMBEDDING -> 0.35f
                    Logger.Stage.SIGNING -> 0.45f
                    Logger.Stage.WRITING -> 0.5f
                    Logger.Stage.DONE -> 1f
                }
                val p = ((index - 1) + within) / total.coerceAtLeast(1)
                onStep(if (stage == Logger.Stage.WRITING || stage == Logger.Stage.SIGNING) STEP_SIGN else STEP_PATCH, p)
            }
        }
        val produced = try {
            ApkPatcher(logger, spec).patch()
        } catch (e: Exception) {
            // Some installed APKs are packed in a way the engine's zip reader won't accept (seen with
            // split APKs written by older patchers). Repack every input in a plain, standard way and
            // try once more before giving up.
            if (!(e.message ?: "").contains("zip", ignoreCase = true)) throw e
            note("Repacking inputs after: ${e.message}")
            apks.forEach { repack(it) }
            output.listFiles()?.forEach { it.delete() }
            ApkPatcher(logger, spec).patch()
        }
        note("Built ${produced.size} file(s)")
        onStep(STEP_SIGN, 1f)
        keystore.delete()
        return produced
    }

    /** If [installed] is a Discord that already has Bloom, copies the original Discord kept inside it. */
    private fun copyOriginalIfPatched(installed: File, dst: File): Boolean = runCatching {
        ZipFile(installed).use { zip ->
            val entry = zip.getEntry("assets/lspatch/origin.apk") ?: return false
            zip.getInputStream(entry).use { i -> dst.outputStream().use { i.copyTo(it) } }
            true
        }
    }.getOrDefault(false)

    /**
     * Rewrites [apk] as a plain zip with the same files. Files Android reads straight from the APK
     * (resources.arsc, native libraries) stay uncompressed; the engine aligns them when it writes.
     */
    private fun repack(apk: File) {
        val tmp = File(apk.parentFile, apk.name + ".tmp")
        ZipFile(apk).use { zip ->
            java.util.zip.ZipOutputStream(tmp.outputStream().buffered()).use { out ->
                for (e in zip.entries().asSequence()) {
                    if (e.isDirectory || e.name.startsWith("META-INF/")) continue
                    val bytes = zip.getInputStream(e).use { it.readBytes() }
                    val entry = java.util.zip.ZipEntry(e.name)
                    if (e.name == "resources.arsc" || e.name.endsWith(".so") || e.method == java.util.zip.ZipEntry.STORED) {
                        val crc = java.util.zip.CRC32().apply { update(bytes) }
                        entry.method = java.util.zip.ZipEntry.STORED
                        entry.size = bytes.size.toLong()
                        entry.compressedSize = bytes.size.toLong()
                        entry.crc = crc.value
                    }
                    out.putNextEntry(entry)
                    out.write(bytes)
                    out.closeEntry()
                }
            }
        }
        if (!apk.delete() || !tmp.renameTo(apk)) error("Couldn't tidy ${apk.name}")
    }

    private fun note(msg: String) {
        synchronized(log) { log.append(msg).append('\n') }
    }

    fun cleanUp() = work.deleteRecursively()

    companion object {
        const val STEP_COPY = 0
        const val STEP_PATCH = 1
        const val STEP_SIGN = 2
        const val STEP_INSTALL = 3

        /** SHA-256 of the certificate Bloom (and LSPatch's app) signs patched Discord with. */
        private const val BLOOM_CERT = "C081890CF2A1ADF13E56D7B50A4F3D8EDB35B7C46D6CCC732DD997B7E433BE1D"

        /**
         * True when the installed Discord is signed differently from what Bloom installs (e.g. the
         * Play Store version). Android only updates an app with the same signature, so that Discord
         * has to be removed first.
         */
        fun needsRemovalFirst(context: Context): Boolean {
            val certs = installedCerts(context) ?: return false // not installed
            return certs.none { it.equals(BLOOM_CERT, ignoreCase = true) }
        }

        private fun installedCerts(context: Context): List<String>? = try {
            val pm = context.packageManager
            val sigs = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val info = if (Build.VERSION.SDK_INT >= 33) pm.getPackageInfo(DISCORD_PACKAGE, PackageManager.PackageInfoFlags.of(PackageManager.GET_SIGNING_CERTIFICATES.toLong()))
                else pm.getPackageInfo(DISCORD_PACKAGE, PackageManager.GET_SIGNING_CERTIFICATES)
                info.signingInfo?.let { if (it.hasMultipleSigners()) it.apkContentsSigners else it.signingCertificateHistory }?.toList() ?: emptyList()
            } else {
                @Suppress("DEPRECATION")
                pm.getPackageInfo(DISCORD_PACKAGE, PackageManager.GET_SIGNATURES).signatures?.toList() ?: emptyList()
            }
            val md = MessageDigest.getInstance("SHA-256")
            sigs.map { s -> md.digest(s.toByteArray()).joinToString("") { "%02X".format(it) } }
        } catch (e: PackageManager.NameNotFoundException) {
            null
        }
    }
}
