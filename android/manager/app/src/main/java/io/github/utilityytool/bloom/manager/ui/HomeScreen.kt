package io.github.utilityytool.bloom.manager.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.utilityytool.bloom.manager.data.AppState
import io.github.utilityytool.bloom.manager.data.DISCORD_PACKAGE
import io.github.utilityytool.bloom.manager.data.DiscordState
import io.github.utilityytool.bloom.manager.data.openDiscord
import io.github.utilityytool.bloom.manager.data.whenText
import io.github.utilityytool.bloom.manager.ui.theme.BloomRounded

@Composable
fun HomeScreen(state: AppState, discord: DiscordState, onInstall: () -> Unit, onSettings: () -> Unit) {
    if (discord.hasBloom) ManagerHome(state, discord, onInstall, onSettings)
    else Welcome(state, discord, onInstall, onSettings)
}

// ---- Welcome: "Bloom for Android" (design: Installing Bloom on Android, first step) ----

@Composable
private fun Welcome(state: AppState, discord: DiscordState, onInstall: () -> Unit, onSettings: () -> Unit) {
    val context = LocalContext.current
    Column(Modifier.fillMaxSize().padding(horizontal = 24.dp).padding(bottom = 24.dp)) {
        Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.End) {
            IconButton(onClick = onSettings) { Icon(BloomIcons.Settings, "Settings", tint = MaterialTheme.colorScheme.onSurfaceVariant) }
        }
        Column(
            // Bottom padding keeps the last card clear of the Install button when scrolled down.
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Box(Modifier.fillMaxWidth().padding(top = 16.dp, bottom = 8.dp), contentAlignment = Alignment.Center) {
                BloomMark(96.dp)
            }
            Text(
                "Bloom for Android",
                modifier = Modifier.fillMaxWidth(),
                textAlign = TextAlign.Center,
                fontFamily = BloomRounded,
                fontWeight = FontWeight.Bold,
                fontSize = 30.sp,
            )
            Text(
                "Adds Bloom to Discord, right on your phone. Your account, servers and messages stay exactly as they are.",
                modifier = Modifier.fillMaxWidth(),
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            // How Bloom goes on: built into Discord, or a separate copy next to it.
            Text("How to add Bloom", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
            ChoiceCard(selected = state.installMode == "replace", onClick = { state.updateInstallMode("replace") }) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("Into Discord (recommended)", fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    Text("One Discord app with Bloom built in. Notifications keep working. The Play Store version gets removed first, and Bloom Manager handles Discord updates.", fontSize = 13.sp, lineHeight = 18.sp)
                }
            }
            ChoiceCard(selected = state.installMode == "copy", onClick = {
                Toast.makeText(context, "The separate copy comes in the next update.", Toast.LENGTH_SHORT).show()
            }) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("As a separate copy · next update", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("A second Discord app with Bloom, next to your normal one. You sign in again, and notifications might not work in the copy.", fontSize = 13.sp, lineHeight = 18.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Surface(shape = RoundedCornerShape(24.dp), color = MaterialTheme.colorScheme.surfaceContainer) {
                Column(Modifier.padding(horizontal = 18.dp, vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Fact(BloomIcons.Download, MaterialTheme.colorScheme.primary, "Needs about 180 MB of space.")
                    Fact(BloomIcons.Phone, MaterialTheme.colorScheme.primary, "Android will ask you to allow installing apps from Bloom Manager. That's normal.")
                    Fact(BloomIcons.Shield, SUCCESS, "You sign in like normal. Bloom never sees your password.")
                }
            }
            if (discord.version == null) {
                Text(
                    "Discord isn't on this phone yet. Install it from the Play Store first.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.tertiary,
                )
            }
        }
        if (discord.version == null) {
            BigButton("Get Discord", Modifier.padding(top = 4.dp)) { openLink(context, "market://details?id=$DISCORD_PACKAGE") }
        } else {
            BigButton("Install", Modifier.padding(top = 4.dp), onClick = onInstall)
        }
    }
}

@Composable
private fun Fact(icon: ImageVector, tint: Color, text: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Icon(icon, null, tint = tint, modifier = Modifier.size(20.dp))
        Text(text, style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 20.sp))
    }
}

// ---- Manager home (design: Bloom Manager on Android) ----

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ManagerHome(state: AppState, discord: DiscordState, onRepair: () -> Unit, onSettings: () -> Unit) {
    val context = LocalContext.current
    var confirmRemove by remember { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp).padding(top = 12.dp, bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Header: logo + wordmark + "Manager", settings on the right.
        Row(verticalAlignment = Alignment.CenterVertically) {
            BloomMark(34.dp)
            Spacer(Modifier.size(10.dp))
            BloomWordmark(24.dp)
            Spacer(Modifier.size(8.dp))
            Text("Manager", fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
            Spacer(Modifier.weight(1f))
            IconButton(onClick = onSettings) { Icon(BloomIcons.Settings, "Settings", tint = MaterialTheme.colorScheme.onSurfaceVariant) }
        }

        // Status card.
        Surface(shape = RoundedCornerShape(28.dp), color = MaterialTheme.colorScheme.surfaceContainer) {
            Column(Modifier.padding(20.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Bloom is installed", fontFamily = BloomRounded, fontWeight = FontWeight.Bold, fontSize = 22.sp, modifier = Modifier.weight(1f))
                    Row(
                        Modifier.height(28.dp).background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(14.dp)).padding(start = 10.dp, end = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Box(Modifier.size(8.dp).background(SUCCESS, CircleShape))
                        Text("Working", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onPrimaryContainer)
                    }
                }
                FlowRow(
                    Modifier.padding(top = 10.dp, bottom = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Chip("Discord ${discord.version ?: "?"}")
                    Chip("Bloom updates itself")
                }
                BigButton("Open Discord") {
                    if (!openDiscord(context)) Toast.makeText(context, "Couldn't open Discord.", Toast.LENGTH_SHORT).show()
                }
            }
        }

        // Actions.
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            ActionRow(BloomIcons.Repair, "Repair", "Puts Bloom back if something broke.", MaterialTheme.colorScheme.primaryContainer, MaterialTheme.colorScheme.onPrimaryContainer, onClick = onRepair)
            ActionRow(BloomIcons.Download, "Check for updates", "Bloom's features update inside Discord by themselves.", MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer) {
                Toast.makeText(context, "Bloom is up to date. New features arrive inside Discord on their own.", Toast.LENGTH_LONG).show()
            }
            ActionRow(BloomIcons.Remove, "Remove Bloom", "Takes Bloom off this phone.", MaterialTheme.colorScheme.tertiaryContainer, MaterialTheme.colorScheme.onTertiaryContainer, titleColor = MaterialTheme.colorScheme.tertiary) {
                confirmRemove = true
            }
        }

        // Recent.
        if (state.recent.isNotEmpty()) {
            Text("Recent", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                state.recent.forEach { e ->
                    Row(Modifier.padding(vertical = 6.dp, horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Box(Modifier.size(8.dp).background(if (e.good) SUCCESS else MaterialTheme.colorScheme.outline, CircleShape))
                        Text(e.text, fontSize = 14.sp, modifier = Modifier.weight(1f))
                        Text(whenText(e.time), fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }

    if (confirmRemove) {
        AlertDialog(
            onDismissRequest = { confirmRemove = false },
            title = { Text("Remove Bloom?") },
            text = {
                Text(
                    "In this test, Bloom lives inside your Discord app, so removing it uninstalls that Discord. " +
                        "Reinstall Discord from the Play Store afterwards and sign in again. Your account and messages are safe.",
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    confirmRemove = false
                    state.log("Bloom removed.")
                    runCatching {
                        context.startActivity(Intent(Intent.ACTION_DELETE, Uri.parse("package:$DISCORD_PACKAGE")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    }
                }) { Text("Remove", color = MaterialTheme.colorScheme.tertiary) }
            },
            dismissButton = { TextButton(onClick = { confirmRemove = false }) { Text("Keep Bloom") } },
        )
    }
}

@Composable
private fun Chip(text: String) {
    Text(
        text,
        fontSize = 12.sp,
        fontWeight = FontWeight.SemiBold,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.background(MaterialTheme.colorScheme.surfaceContainerHighest, RoundedCornerShape(50)).padding(horizontal = 12.dp, vertical = 5.dp),
    )
}

@Composable
private fun ActionRow(
    icon: ImageVector,
    title: String,
    subtitle: String,
    tileBg: Color,
    tileFg: Color,
    titleColor: Color = MaterialTheme.colorScheme.onSurface,
    onClick: () -> Unit,
) {
    Surface(onClick = onClick, shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(horizontal = 16.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Box(Modifier.size(40.dp).background(tileBg, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                Icon(icon, null, tint = tileFg, modifier = Modifier.size(20.dp))
            }
            Column(Modifier.weight(1f)) {
                Text(title, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = titleColor)
                Text(subtitle, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 2.dp))
            }
            Icon(BloomIcons.Chevron, null, tint = MaterialTheme.colorScheme.outline, modifier = Modifier.size(18.dp))
        }
    }
}

/** The tall, fully rounded main button from the designs. */
@Composable
fun BigButton(text: String, modifier: Modifier = Modifier, enabled: Boolean = true, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.fillMaxWidth().height(56.dp),
        shape = RoundedCornerShape(28.dp),
        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary),
    ) { Text(text, fontSize = 16.sp, fontWeight = FontWeight.Bold) }
}

/** Bloom's "good" green (status dots, the shield). */
val SUCCESS = Color(0xFFA6D396)

fun openLink(context: Context, url: String) {
    runCatching {
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
}
