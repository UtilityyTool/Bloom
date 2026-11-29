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
            // A Discord that already has Bloom keeps each original piece inside the patched one;
            // use those originals, so nothing gets built in twice and the files stay clean.
            if (copyOriginalIfPatched(src, dst)) note("Using the original kept inside ${src.name}")
            else src.copyTo(dst, overwrite = true)
            onStep(STEP_COPY, (i + 1f) / sources.size)
        }

        // Bloom's loader and the signing key, from the Manager's own files.
        val loader = File(modules, "bloom-loader.apk")
        context.assets.open("bloom/bloom-loader.apk").use { i -> loader.outputStream().use { i.copyTo(it) } }
        val keystore = File(work, "key.bks")
        context.assets.open("patch-keystore.bks").use { i -> keystore.outputStream().use { i.copyTo(it) } }

        // 2 + 3. Patch and sign, in two passes:
        //  A. the main APK, with Bloom added and Discord's original signature recorded (Discord
        //     checks it, so the loader reports the original back);
        //  B. Discord's extra pieces (split APKs), repacked unchanged and signed to match.
        //     These don't need the original signature, which a split re-installed earlier may not
        //     carry in a readable form, so pass B doesn't ask for it.
        onStep(STEP_PATCH, 0f)
        val base = File(input, "base.apk")
        val splits = input.listFiles()!!.filter { it.name != "base.apk" }.sortedBy { it.name }
        val key = KeystoreSpec.of(keystore, "123456", "key0", "123456")
        fun spec(apks: List<File>, out: File, sigBypass: Int) = PatchSpec.builder()
            .apks(apks)
            .outputDir(out)
            .useManager(false) // Bloom is built in ("integrated"), no LSPatch app needed afterwards
            .debuggable(false)
            .sigBypassLevel(sigBypass)
            .injectDex(false)
            .forceOverwrite(true)
            .verbose(false)
            .modules(listOf(loader))
            .keystore(key)
            .manifestOverrides(ManifestOverrides.builder().build())
            .build()
        fun logger(from: Float, to: Float) = object : Logger() {
            override fun d(msg: String) = Unit
            override fun i(msg: String) = note(msg)
            override fun e(msg: String) = note("ERROR: $msg")
            override fun stage(stage: Logger.Stage, index: Int, total: Int) {
                val within = when (stage) {
                    Logger.Stage.READING -> 0.05f
                    Logger.Stage.REWRITING, Logger.Stage.PACKING_SPLIT -> 0.2f
                    Logger.Stage.INJECTING, Logger.Stage.EMBEDDING -> 0.35f
                    Logger.Stage.SIGNING -> 0.45f
                    Logger.Stage.WRITING -> 0.5f
                    Logger.Stage.DONE -> 1f
                }
                val p = from + (to - from) * (((index - 1) + within) / total.coerceAtLeast(1))
                onStep(if (stage == Logger.Stage.WRITING || stage == Logger.Stage.SIGNING) STEP_SIGN else STEP_PATCH, p)
            }
        }

        // A. Main APK.
        val outA = File(output, "main").apply { mkdirs() }
        val main = ApkPatcher(logger(0f, if (splits.isEmpty()) 1f else 0.7f), spec(listOf(base), outA, 2)).patch()

        // B. Splits. The engine treats a lone APK as a main one, so a single split goes in with a
        //    copy of the main APK whose result is then thrown away.
        val produced = main.toMutableList()
        if (splits.isNotEmpty()) {
            val outB = File(output, "splits").apply { mkdirs() }
            val inputs = if (splits.size >= 2) splits else listOf(base) + splits
            var tries = 0
            while (true) {
                outB.listFiles()?.forEach { it.delete() }
                try {
                    val out = ApkPatcher(logger(0.7f, 1f), spec(inputs, outB, 0)).patch()
                    produced += out.filter { !it.name.startsWith("base") }
                    break
                } catch (e: Exception) {
                    // A split written by an earlier patch can be packed in a way the engine's zip
                    // reader won't open. Repack just that file in a standard way and go again.
                    val bad = Regex("zip file '([^']+)'").find(e.message ?: "")?.groupValues?.get(1)?.let(::File)
                    if (bad == null || !bad.exists() || bad == base || ++tries > splits.size) throw e
                    note("Repacking ${bad.name}")
                    repack(bad)
                }
            }
        }
        note("Built ${produced.size} file(s)")
        onStep(STEP_SIGN, 1f)
        keystore.delete()
        return produced
    }

    /**
     * If [installed] is a piece of a Discord that already has Bloom, copies the original kept inside
     * it. Unwraps more than once if an earlier repair wrapped an already-wrapped piece.
     */
    private fun copyOriginalIfPatched(installed: File, dst: File): Boolean {
        var current = installed
        var found = false
        repeat(4) {
            val next = File(dst.parentFile, dst.name + ".unwrap$it")
            val ok = runCatching {
                ZipFile(current).use { zip ->
                    val entry = zip.getEntry("assets/lspatch/origin.apk") ?: return@runCatching false
                    zip.getInputStream(entry).use { i -> next.outputStream().use { i.copyTo(it) } }
                    true
                }
            }.getOrDefault(false)
            if (!ok) {
                next.delete()
                if (found) { dst.delete(); current.renameTo(dst) }
                return found
            }
            if (found) current.delete()
            current = next
            found = true
        }
        dst.delete()
        current.renameTo(dst)
        return true
    }

    /**
     * Rewrites [apk] as a plain zip with the same files, laid out the way Android needs:
     * native libraries (.so) and resources.arsc are stored uncompressed, and native libraries start
     * on a 4 KiB page boundary (resources.arsc on 4 bytes), because Android reads them straight out
     * of the APK. The engine keeps this layout when it signs the file, so it has to be right here.
     */
    private fun repack(apk: File) {
        val tmp = File(apk.parentFile, apk.name + ".tmp")
        val counter = CountingStream(tmp.outputStream().buffered())
        ZipFile(apk).use { zip ->
            java.util.zip.ZipOutputStream(counter).use { out ->
                for (e in zip.entries().asSequence()) {
                    // Skip old signatures and anything a previous patch left behind.
                    if (e.isDirectory || e.name.startsWith("META-INF/") || e.name.startsWith("assets/lspatch/")) continue
                    val entry = java.util.zip.ZipEntry(e.name)
                    val store = e.name.endsWith(".so") || e.name == "resources.arsc" || e.method == java.util.zip.ZipEntry.STORED
                    if (store) {
                        // Stored files need their size and checksum up front: read once to measure,
                        // then again to copy, so even huge files never sit in memory.
                        val crc = java.util.zip.CRC32()
                        var size = 0L
                        zip.getInputStream(e).use { input ->
                            val buf = ByteArray(64 * 1024)
                            while (true) {
                                val n = input.read(buf)
                                if (n < 0) break
                                crc.update(buf, 0, n)
                                size += n
                            }
                        }
                        entry.method = java.util.zip.ZipEntry.STORED
                        entry.size = size
                        entry.compressedSize = size
                        entry.crc = crc.value
                        // Pad the header's extra field so the file data starts on the boundary.
                        val align = if (e.name.endsWith(".so")) 4096 else 4
                        val nameLen = e.name.toByteArray(Charsets.UTF_8).size
                        val dataStart = counter.count + 30 + nameLen + 6 // 6 = padding field header + 2
                        val pad = ((align - (dataStart % align)) % align).toInt()
                        val extra = ByteArray(6 + pad)
                        // Field id 0xD935 (used by Android's zipalign), then its length, then the alignment.
                        extra[0] = 0x35; extra[1] = 0xD9.toByte()
                        val len = 2 + pad
                        extra[2] = (len and 0xFF).toByte(); extra[3] = (len shr 8 and 0xFF).toByte()
                        extra[4] = (align and 0xFF).toByte(); extra[5] = (align shr 8 and 0xFF).toByte()
                        entry.extra = extra
                    }
                    out.putNextEntry(entry)
                    zip.getInputStream(e).use { it.copyTo(out, 64 * 1024) }
                    out.closeEntry()
                }
            }
        }
        if (!apk.delete() || !tmp.renameTo(apk)) error("Couldn't tidy ${apk.name}")
    }

    /** Counts the bytes written, so [repack] knows where each file's data will start. */
    private class CountingStream(private val inner: java.io.OutputStream) : java.io.OutputStream() {
        var count = 0L
            private set
        override fun write(b: Int) { inner.write(b); count++ }
        override fun write(b: ByteArray, off: Int, len: Int) { inner.write(b, off, len); count += len }
        override fun flush() = inner.flush()
        override fun close() = inner.close()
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
