package io.github.utilityytool.bloom.manager.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import io.github.utilityytool.bloom.manager.data.AppState
import io.github.utilityytool.bloom.manager.data.readDiscord
import io.github.utilityytool.bloom.manager.ui.theme.BloomRounded
import io.github.utilityytool.bloom.manager.ui.theme.ThemeMode

private const val REPO = "https://github.com/UtilityyTool/Bloom"

/**
 * Settings, kept to what's useful: the app's look, help when something goes wrong, and about.
 * Grouped into rounded cards like the rest of the Manager.
 */
@Composable
fun SettingsScreen(state: AppState, onBack: () -> Unit, onCheckUpdates: () -> Unit) {
    val context = LocalContext.current
    val version = runCatching {
        val name = context.packageManager.getPackageInfo(context.packageName, 0).versionName
        "$name · build ${io.github.utilityytool.bloom.manager.data.installedVersionCode(context)}"
    }.getOrNull() ?: "?"
    val discord = readDiscord(context)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 24.dp)) {
        Row(Modifier.padding(top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(BloomIcons.Back, "Back") }
            Spacer(Modifier.size(4.dp))
            Text("Settings", fontFamily = BloomRounded, fontWeight = FontWeight.Bold, fontSize = 22.sp)
        }

        Section("Look")
        Group {
            listOf(ThemeMode.SYSTEM to "Match my phone", ThemeMode.DARK to "Dark", ThemeMode.LIGHT to "Light").forEachIndexed { i, (mode, label) ->
                if (i > 0) Divider()
                Row(
                    Modifier
                        .fillMaxWidth()
                        .selectable(selected = state.themeMode == mode, role = Role.RadioButton) { state.updateThemeMode(mode) }
                        .padding(horizontal = 16.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(label, fontSize = 16.sp, modifier = Modifier.weight(1f))
                    RadioButton(selected = state.themeMode == mode, onClick = null)
                }
            }
        }

        Section("Help")
        Group {
            LinkRow(BloomIcons.Guide, "Setup guide", "How to add Bloom to Discord, step by step.") { openLink(context, "$REPO/blob/main/docs/android-test.md") }
            Divider()
            LinkRow(BloomIcons.Bug, "Report a problem", "Opens a new issue on GitHub.") { openLink(context, "$REPO/issues/new") }
        }

        Section("About")
        Group {
            InfoRow(BloomIcons.Info, "Bloom Manager", version)
            Divider()
            Surface(onClick = {
                onCheckUpdates()
                android.widget.Toast.makeText(context, "Checking for a newer Manager…", android.widget.Toast.LENGTH_SHORT).show()
            }, color = MaterialTheme.colorScheme.surfaceContainer) {
                RowContent(BloomIcons.Download, "Check for Manager updates", "Also checks every time the app opens.") {}
            }
            Divider()
            InfoRow(BloomIcons.Phone, "Discord", discord.version?.let { if (discord.hasBloom) "$it · with Bloom" else it } ?: "Not installed")
            Divider()
            LinkRow(BloomIcons.Code, "Source code", "Bloom is open source.") { openLink(context, REPO) }
            Divider()
            LinkRow(BloomIcons.License, "License", "GPL-3.0") { openLink(context, "$REPO/blob/main/LICENSE") }
        }

        Text(
            "Test build. Not made by or affiliated with Discord. Client mods go against Discord's terms of service.",
            fontSize = 13.sp,
            lineHeight = 18.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 16.dp),
        )
    }
}

@Composable
private fun Section(title: String) {
    Text(
        title,
        fontSize = 14.sp,
        fontWeight = FontWeight.SemiBold,
        color = MaterialTheme.colorScheme.primary,
        modifier = Modifier.padding(start = 8.dp, top = 20.dp, bottom = 8.dp),
    )
}

@Composable
private fun Group(content: @Composable () -> Unit) {
    Surface(shape = RoundedCornerShape(24.dp), color = MaterialTheme.colorScheme.surfaceContainer, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(vertical = 4.dp)) { content() }
    }
}

@Composable
private fun Divider() = HorizontalDivider(Modifier.padding(horizontal = 16.dp), color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))

@Composable
private fun LinkRow(icon: ImageVector, title: String, subtitle: String, onClick: () -> Unit) {
    Surface(onClick = onClick, color = MaterialTheme.colorScheme.surfaceContainer) {
        RowContent(icon, title, subtitle) {
            Icon(BloomIcons.External, null, tint = MaterialTheme.colorScheme.outline, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
private fun InfoRow(icon: ImageVector, title: String, value: String) {
    RowContent(icon, title, value) {}
}

@Composable
private fun RowContent(icon: ImageVector, title: String, subtitle: String, trailing: @Composable () -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Icon(icon, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(24.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 16.sp)
            Text(subtitle, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        trailing()
    }
}

