package io.github.utilityytool.bloom.manager.ui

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
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.utilityytool.bloom.manager.data.AppState
import io.github.utilityytool.bloom.manager.data.openDiscord
import io.github.utilityytool.bloom.manager.ui.theme.BloomRounded
import kotlinx.coroutines.delay

/**
 * The install steps (design: "Installing Bloom on Android"): a large wavy bar, the current step
 * with its percentage, and a checklist where the active step has a small wavy spinner.
 *
 * Test build: the screens are real, but the patching engine behind them is the next piece being
 * built, so for now the steps play through as a preview and say so.
 */
@Composable
fun InstallScreen(state: AppState, discordVersion: String?, onDone: () -> Unit) {
    var step by remember { mutableIntStateOf(1) } // 1 = installing, 2 = ready
    var progress by remember { mutableFloatStateOf(0f) }

    val steps = listOf(
        "Getting Discord ${discordVersion ?: ""}".trim() to 0.45f,
        "Adding Bloom" to 0.7f,
        "Getting the app ready" to 0.88f,
        "Waiting for you to tap Install" to 1f,
    )

    LaunchedEffect(Unit) {
        val start = System.currentTimeMillis()
        while (progress < 1f) {
            progress = ((System.currentTimeMillis() - start) / 5000f).coerceAtMost(1f)
            delay(16)
        }
        delay(600)
        state.log("Install preview finished.")
        step = 2
    }

    AnimatedContent(step, transitionSpec = { fadeIn(tween(300)) togetherWith fadeOut(tween(200)) }, label = "install") { s ->
        Column(Modifier.fillMaxSize().padding(horizontal = 24.dp).padding(top = 40.dp, bottom = 24.dp)) {
            if (s == 1) Installing(progress, steps) else Ready(onDone)
        }
    }
}

@Composable
private fun Installing(progress: Float, steps: List<Pair<String, Float>>) {
    var prev = 0f
    var stage = "Done"
    val rows = steps.map { (label, until) ->
        val st = when {
            progress >= until -> 2
            progress >= prev -> 1
            else -> 0
        }
        if (st == 1) stage = "$label…"
        prev = until
        Triple(label, st, until)
    }

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        PreviewNote()
        Text("Installing Bloom", fontFamily = BloomRounded, fontWeight = FontWeight.Bold, fontSize = 28.sp)
        Text("Keep Bloom Manager open. This takes about a minute.", fontSize = 15.sp, lineHeight = 22.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Row(Modifier.fillMaxWidth().padding(top = 8.dp)) {
            Text(stage, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
            Text("${(progress * 100).toInt()}%", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        WavyLinearProgress(progress, large = true, label = "Installing Bloom")
        Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            rows.forEach { (label, st, _) ->
                Row(Modifier.padding(vertical = 9.dp, horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                    Box(Modifier.size(28.dp), contentAlignment = Alignment.Center) {
                        when (st) {
                            1 -> WavyCircularProgress(24.dp, label = label)
                            2 -> Box(Modifier.size(28.dp).background(MaterialTheme.colorScheme.primary, CircleShape), contentAlignment = Alignment.Center) {
                                Icon(BloomIcons.Check, null, tint = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(14.dp))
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
private fun androidx.compose.foundation.layout.ColumnScope.Ready(onDone: () -> Unit) {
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
                append("Open Discord, sign in, then tap ")
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)) { append("Bloom") }
                append(" in your profile's bottom bar.")
            },
            textAlign = TextAlign.Center,
            fontSize = 15.sp,
            lineHeight = 22.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        PreviewNote()
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        BigButton("Open Discord") {
            if (!openDiscord(context)) Toast.makeText(context, "Couldn't open Discord.", Toast.LENGTH_SHORT).show()
        }
        TextButton(onClick = onDone, modifier = Modifier.fillMaxWidth().height(48.dp)) {
            Text("Done", fontSize = 15.sp, fontWeight = FontWeight.Bold)
        }
    }
}

/** Says plainly that the install steps are a preview in this test build. */
@Composable
private fun PreviewNote() {
    Text(
        "Preview: the real installer is the next piece being built. For now, add Bloom with the LSPatch guide.",
        fontSize = 13.sp,
        lineHeight = 18.sp,
        color = MaterialTheme.colorScheme.onTertiaryContainer,
        modifier = Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.tertiaryContainer, RoundedCornerShape(16.dp)).padding(horizontal = 14.dp, vertical = 10.dp),
    )
}
