package io.github.utilityytool.bloom.manager.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import io.github.utilityytool.bloom.manager.data.AppState
import io.github.utilityytool.bloom.manager.data.DISCORD_PACKAGE
import io.github.utilityytool.bloom.manager.data.openDiscord
import io.github.utilityytool.bloom.manager.data.readDiscord
import io.github.utilityytool.bloom.manager.install.ApkInstaller
import io.github.utilityytool.bloom.manager.install.BloomPatcher
import io.github.utilityytool.bloom.manager.install.InstallEvents
import io.github.utilityytool.bloom.manager.ui.theme.BloomRounded
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

private sealed interface Phase {
    /** Building: [step] is which row is active, [progress] 0–1 overall. */
    data class Working(val step: Int, val progress: Float) : Phase
    /** Android only updates an app with the same signature: the Play Store Discord must go first. */
    data class RemoveFirst(val files: List<File>) : Phase
    /** Waiting on Android's own "Install?" screen. */
    data class Confirming(val files: List<File>) : Phase
    data object Ready : Phase
    data class Failed(val message: String, val details: String) : Phase
    data object NeedsPermission : Phase
}

/**
 * The real install (design: "Installing Bloom on Android"): copy Discord → add Bloom → sign →
 * Android's installer. A large wavy bar and a checklist with a small wavy spinner on the active row.
 */
@Composable
fun InstallScreen(state: AppState, discordVersion: String?, onDone: () -> Unit) {
    val context = LocalContext.current
    var phase by remember { mutableStateOf<Phase>(Phase.Working(BloomPatcher.STEP_COPY, 0f)) }
    var attempt by remember { mutableStateOf(0) }

    // Hear how Android's installer finished.
    DisposableEffect(Unit) {
        InstallEvents.listener = { r ->
            phase = when (r) {
                InstallEvents.Result.Success -> {
                    state.log("Bloom installed.", good = true)
                    Phase.Ready
                }
                InstallEvents.Result.Cancelled -> Phase.Failed("cancelled", "Android install: cancelled")
                is InstallEvents.Result.Failed -> Phase.Failed(r.message, "Android install: ${r.message}")
            }
        }
        onDispose { InstallEvents.listener = null }
    }

    // Build.
    LaunchedEffect(attempt) {
        if (!ApkInstaller.canInstall(context)) {
            phase = Phase.NeedsPermission
            return@LaunchedEffect
        }
        phase = Phase.Working(BloomPatcher.STEP_COPY, 0f)
        val patcher = BloomPatcher(context)
        val result = withContext(Dispatchers.IO) {
            runCatching {
                patcher.run { step, p ->
                    // Copy 0–15 %, patch 15–60 %, sign 60–90 %, install 90–100 %.
                    val overall = when (step) {
                        BloomPatcher.STEP_COPY -> 0.15f * p
                        BloomPatcher.STEP_PATCH -> 0.15f + 0.45f * p
                        else -> 0.6f + 0.3f * p
                    }
                    // Only ever move forward: the engine reports each file's stages in turn, which
                    // would otherwise make the rows and the bar jump back and forth.
                    val prev = phase as? Phase.Working
                    phase = Phase.Working(
                        maxOf(step, prev?.step ?: 0),
                        maxOf(overall, prev?.progress ?: 0f),
                    )
                }
            }
        }
        result.onSuccess { files ->
            phase = if (BloomPatcher.needsRemovalFirst(context)) Phase.RemoveFirst(files) else install(context, files)
        }.onFailure { e ->
            patcher.cleanUp()
            phase = Phase.Failed("${e.javaClass.simpleName}: ${e.message}", patcher.log.toString() + "\n" + e.stackTraceToString().take(3000))
        }
    }

    // After the user removes the Play Store Discord (or allows installs), carry on by itself.
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val obs = LifecycleEventObserver { _, e ->
            if (e != Lifecycle.Event.ON_RESUME) return@LifecycleEventObserver
            val p = phase
            if (p is Phase.RemoveFirst && readDiscord(context).version == null) phase = install(context, p.files)
            if (p is Phase.NeedsPermission && ApkInstaller.canInstall(context)) attempt++
        }
        owner.lifecycle.addObserver(obs)
        onDispose { owner.lifecycle.removeObserver(obs) }
    }

    val key = when (phase) {
        is Phase.Working, is Phase.Confirming -> 0
        else -> phase.javaClass.simpleName.hashCode()
    }
    AnimatedContent(key, transitionSpec = { fadeIn(tween(300)) togetherWith fadeOut(tween(200)) }, label = "install") { _ ->
        Column(Modifier.fillMaxSize().padding(horizontal = 24.dp).padding(top = 40.dp, bottom = 24.dp)) {
            when (val p = phase) {
                is Phase.Working -> Installing(p.step, p.progress, discordVersion)
                is Phase.Confirming -> Installing(BloomPatcher.STEP_INSTALL, 0.95f, discordVersion)
                is Phase.RemoveFirst -> RemoveFirst()
                Phase.NeedsPermission -> NeedsPermission()
                Phase.Ready -> Ready(onDone)
                is Phase.Failed -> Failed(p, onRetry = { attempt++ }, onDone = onDone)
            }
        }
    }
}

private fun install(context: Context, files: List<File>): Phase =
    runCatching {
        ApkInstaller.installAll(context, files)
        Phase.Confirming(files) as Phase
    }.getOrElse { Phase.Failed(it.message ?: "installer", it.stackTraceToString().take(2000)) }

@Composable
private fun Installing(step: Int, progress: Float, version: String?) {
    val rows = listOf(
        "Copying Discord ${version ?: ""}".trim(),
        "Adding Bloom",
        "Signing the app",
        "Waiting for you to tap Install",
    )
    val stage = rows.getOrElse(step) { "Working" } + "…"

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("Installing Bloom", fontFamily = BloomRounded, fontWeight = FontWeight.Bold, fontSize = 28.sp)
        Text("Keep Bloom Manager open. This takes about a minute.", fontSize = 15.sp, lineHeight = 22.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Row(Modifier.fillMaxWidth().padding(top = 8.dp)) {
            Text(stage, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
            Text("${(progress * 100).toInt()}%", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        // Glide between readings instead of snapping.
        val shown by androidx.compose.animation.core.animateFloatAsState(
            progress,
            androidx.compose.animation.core.tween(450, easing = androidx.compose.animation.core.FastOutSlowInEasing),
            label = "install progress",
        )
        WavyLinearProgress(shown, large = true, label = "Installing Bloom")
        Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            rows.forEachIndexed { i, label ->
                val st = when {
                    i < step -> 2
                    i == step -> 1
                    else -> 0
                }
                Row(Modifier.padding(vertical = 9.dp, horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Box(Modifier.size(28.dp), contentAlignment = Alignment.Center) {
                        when (st) {
                            1 -> WavyCircularProgress(24.dp, label = label)
                            2 -> Box(Modifier.size(28.dp).background(MaterialTheme.colorScheme.primary, CircleShape), contentAlignment = Alignment.Center) {
                                Icon(BloomIcons.Check, null, tint = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(16.dp))
                            }
                            else -> Box(Modifier.size(28.dp).border(2.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape))
                        }
                    }
                    Text(label, fontSize = 15.sp, color = if (st == 0) MaterialTheme.colorScheme.outline else MaterialTheme.colorScheme.onSurface)
                }
            }
        }
    }
}

@Composable
private fun ColumnScope.RemoveFirst() {
    val context = LocalContext.current
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("One more step", fontFamily = BloomRounded, fontWeight = FontWeight.Bold, fontSize = 28.sp)
        Text(
            "Bloom is ready to install, but your current Discord came from the Play Store. Android only lets an app " +
                "replace itself, so that Discord has to be removed first.",
            fontSize = 15.sp, lineHeight = 22.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            "Your account, servers and messages are safe: they live on Discord's servers. You'll just sign in again. " +
                "Bloom carries on by itself as soon as Discord is removed.",
            fontSize = 15.sp, lineHeight = 22.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    BigButton("Remove Play Store Discord") {
        runCatching { context.startActivity(Intent(Intent.ACTION_DELETE, Uri.parse("package:$DISCORD_PACKAGE")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    }
}

@Composable
private fun ColumnScope.NeedsPermission() {
    val context = LocalContext.current
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text("Allow installing", fontFamily = BloomRounded, fontWeight = FontWeight.Bold, fontSize = 28.sp)
        Text(
            "Android needs your OK for Bloom Manager to install apps. Turn on \"Allow from this source\", then come back. Bloom carries on by itself.",
            fontSize = 15.sp, lineHeight = 22.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    BigButton("Open settings") { ApkInstaller.openInstallPermission(context) }
}

@Composable
private fun ColumnScope.Failed(p: Phase.Failed, onRetry: () -> Unit, onDone: () -> Unit) {
    val context = LocalContext.current
    val problem = io.github.utilityytool.bloom.manager.install.explain(p.message)
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("Bloom couldn't install", fontFamily = BloomRounded, fontWeight = FontWeight.Bold, fontSize = 28.sp)
        Text(problem.what, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, lineHeight = 24.sp)
        Text(problem.fix, fontSize = 15.sp, lineHeight = 22.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text("Nothing on your phone was changed.", fontSize = 13.sp, color = MaterialTheme.colorScheme.outline, modifier = Modifier.padding(top = 4.dp))
        TextButton(onClick = {
            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            cm.setPrimaryClip(ClipData.newPlainText("Bloom install details", "Bloom Manager install failed\n${problem.what}\n${p.message}\n\n${p.details}"))
            Toast.makeText(context, "Details copied.", Toast.LENGTH_SHORT).show()
        }, contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 0.dp)) { Text("Copy details", fontSize = 15.sp) }
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        BigButton("Try again", onClick = onRetry)
        TextButton(onClick = onDone, modifier = Modifier.fillMaxWidth().height(48.dp)) { Text("Back", fontSize = 15.sp, fontWeight = FontWeight.Bold) }
    }
}

@Composable
private fun ColumnScope.Ready(onDone: () -> Unit) {
    val context = LocalContext.current
    Column(
        Modifier.weight(1f).fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
    ) {
        Box(Modifier.size(72.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape), contentAlignment = Alignment.Center) {
            Icon(BloomIcons.Check, null, tint = MaterialTheme.colorScheme.onPrimaryContainer, modifier = Modifier.size(34.dp))
        }
        Text("Bloom is ready", fontFamily = BloomRounded, fontWeight = FontWeight.Bold, fontSize = 28.sp)
        Text(
            buildAnnotatedString {
                append("Open Discord, sign in if it asks, then tap ")
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)) { append("Bloom") }
                append(" in your profile's bottom bar.")
            },
            textAlign = TextAlign.Center, fontSize = 15.sp, lineHeight = 22.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        BigButton("Open Discord") {
            if (!openDiscord(context)) Toast.makeText(context, "Couldn't open Discord.", Toast.LENGTH_SHORT).show()
        }
        TextButton(onClick = onDone, modifier = Modifier.fillMaxWidth().height(48.dp)) { Text("Done", fontSize = 15.sp, fontWeight = FontWeight.Bold) }
    }
}
