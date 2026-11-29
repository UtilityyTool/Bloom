package io.github.utilityytool.bloom.manager.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import io.github.utilityytool.bloom.manager.data.ManagerUpdate
import io.github.utilityytool.bloom.manager.data.checkManagerUpdate
import io.github.utilityytool.bloom.manager.data.downloadManager
import io.github.utilityytool.bloom.manager.install.ApkInstaller
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private sealed interface Step {
    data object Offer : Step
    data class Downloading(val progress: Float) : Step
    data object NeedsPermission : Step
    data class Failed(val message: String) : Step
}

/**
 * Checks GitHub for a newer Bloom Manager when the app opens, and if there is one shows a pop-up:
 * "Update now" downloads it (wavy progress) and hands it to Android's installer.
 * [checkNow] bumps to check again (e.g. from Settings).
 */
@Composable
fun ManagerUpdatePrompt(checkNow: Int = 0) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var update by remember { mutableStateOf<ManagerUpdate?>(null) }
    var step by remember { mutableStateOf<Step>(Step.Offer) }
    var dismissed by remember { mutableStateOf(false) }

    LaunchedEffect(checkNow) {
        dismissed = false
        step = Step.Offer
        update = withContext(Dispatchers.IO) { checkManagerUpdate(context) }
    }

    val u = update ?: return
    if (dismissed) return

    fun start() {
        if (!ApkInstaller.canInstall(context)) {
            step = Step.NeedsPermission
            return
        }
        step = Step.Downloading(0f)
        scope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching { downloadManager(context, u) { p -> step = Step.Downloading(p) } }
            }
            result.onSuccess { file ->
                runCatching { ApkInstaller.install(context, file) }
                    .onSuccess { dismissed = true }
                    .onFailure { step = Step.Failed(it.message ?: "Android's installer refused the file.") }
            }.onFailure { step = Step.Failed(it.message ?: "The download failed. Check your internet and try again.") }
        }
    }

    val s = step
    AlertDialog(
        onDismissRequest = { if (s !is Step.Downloading) dismissed = true },
        icon = { Icon(BloomIcons.Download, null) },
        title = { Text(if (s is Step.Downloading) "Downloading update" else "Bloom Manager update") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                when (s) {
                    Step.Offer -> Text("Version ${u.versionName} (build ${u.versionCode}) is ready. It takes a few seconds and keeps your settings.")
                    is Step.Downloading -> {
                        Text("${(s.progress * 100).toInt()}%", color = MaterialTheme.colorScheme.onSurfaceVariant)
                        WavyLinearProgress(s.progress, Modifier.padding(top = 4.dp), label = "Downloading update")
                    }
                    Step.NeedsPermission -> Text(
                        "Android needs your OK for Bloom Manager to install updates. Turn on \"Allow from this source\", then come back and tap Update now.",
                    )
                    is Step.Failed -> Text(s.message, color = MaterialTheme.colorScheme.tertiary)
                }
            }
        },
        confirmButton = {
            when (s) {
                Step.Offer, is Step.Failed -> TextButton(onClick = { start() }) { Text(if (s is Step.Failed) "Try again" else "Update now") }
                Step.NeedsPermission -> TextButton(onClick = {
                    ApkInstaller.openInstallPermission(context)
                    step = Step.Offer
                }) { Text("Open settings") }
                is Step.Downloading -> Unit
            }
        },
        dismissButton = {
            if (s !is Step.Downloading) TextButton(onClick = { dismissed = true }) { Text("Later") }
        },
    )
}
