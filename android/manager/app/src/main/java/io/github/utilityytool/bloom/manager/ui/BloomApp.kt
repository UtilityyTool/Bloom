package io.github.utilityytool.bloom.manager.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.compose.runtime.DisposableEffect
import io.github.utilityytool.bloom.manager.data.AppState
import io.github.utilityytool.bloom.manager.data.readDiscord

enum class Screen { HOME, INSTALL, SETTINGS }

/**
 * The Manager, following the "Android" page of the designs:
 *  - no Bloom yet → the welcome screen ("Bloom for Android") with Install;
 *  - Bloom installed → the Manager home (status card, Repair / Updates / Remove, Recent);
 *  - Install → the wavy-progress install steps.
 * Settings opens from the gear on the home screen.
 */
@Composable
fun BloomApp(state: AppState) {
    val context = LocalContext.current
    var screen by rememberSaveable { mutableStateOf(Screen.HOME) }
    var discord by remember { mutableStateOf(readDiscord(context)) }
    var updateCheck by remember { mutableStateOf(0) }

    // Look at Discord again whenever the Manager comes back to the front (e.g. after installing).
    val owner = LocalLifecycleOwner.current
    DisposableEffect(owner) {
        val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_RESUME) discord = readDiscord(context) }
        owner.lifecycle.addObserver(obs)
        onDispose { owner.lifecycle.removeObserver(obs) }
    }
    LaunchedEffect(screen) { if (screen == Screen.HOME) discord = readDiscord(context) }

    BackHandler(enabled = screen != Screen.HOME) { screen = Screen.HOME }

    Box(Modifier.fillMaxSize().systemBarsPadding()) {
        AnimatedContent(
            targetState = screen,
            transitionSpec = {
                val forward = targetState != Screen.HOME
                (slideInHorizontally(tween(320)) { w -> if (forward) w / 6 else -w / 6 } + fadeIn(tween(220)))
                    .togetherWith(slideOutHorizontally(tween(320)) { w -> if (forward) -w / 6 else w / 6 } + fadeOut(tween(160)))
            },
            label = "screen",
        ) { s ->
            when (s) {
                Screen.HOME -> HomeScreen(
                    state = state,
                    discord = discord,
                    onInstall = { screen = Screen.INSTALL },
                    onSettings = { screen = Screen.SETTINGS },
                )
                Screen.INSTALL -> InstallScreen(
                    state = state,
                    discordVersion = discord.version,
                    onDone = { screen = Screen.HOME },
                )
                Screen.SETTINGS -> SettingsScreen(state, onBack = { screen = Screen.HOME }, onCheckUpdates = { updateCheck++ })
            }
        }
        // Pops up when a newer Manager is on GitHub.
        ManagerUpdatePrompt(updateCheck)
    }
}
