package io.github.utilityytool.bloom.manager.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

// Bloom's wavy progress (design: "WavyProgress" / "ProgressSpec").
// The filled part is a gentle sine wave that drifts; the rest is a flat track with a small gap
// and a stop dot at the end. The wave eases in at the start and flattens out right at the end.

/** 0 → 1 at the start and back to 0 near the end, so the wave never pokes past the ends. */
private fun ramp(p: Float): Float =
    (((p - 0.04f) / 0.06f).coerceIn(0f, 1f)) * (((0.985f - p) / 0.035f).coerceIn(0f, 1f))

/**
 * A linear wavy bar. [progress] null = indeterminate (a wave segment sweeping across).
 * [large] uses the 8 dp stroke from the spec; otherwise 4 dp.
 */
@Composable
fun WavyLinearProgress(
    progress: Float?,
    modifier: Modifier = Modifier,
    large: Boolean = false,
    label: String = "Progress",
) {
    val active = MaterialTheme.colorScheme.primary
    val track = MaterialTheme.colorScheme.secondaryContainer
    val time = rememberInfiniteTransition(label = "wave")
    // One full wave drift per second.
    val phase by time.animateFloat(0f, (2 * PI).toFloat(), infiniteRepeatable(tween(1000, easing = LinearEasing)), label = "phase")
    val sweep by time.animateFloat(0f, 1f, infiniteRepeatable(tween(1800, easing = LinearEasing), RepeatMode.Restart), label = "sweep")
    val sw: Dp = if (large) 8.dp else 4.dp
    val height = sw + 3.dp * 2 + 2.dp

    Canvas(
        modifier
            .fillMaxWidth()
            .height(height)
            .semantics {
                contentDescription = label
                if (progress != null) progressBarRangeInfo = ProgressBarRangeInfo(progress, 0f..1f)
            },
    ) {
        val s = sw.toPx()
        val amp = 3.dp.toPx()
        val gap = 4.dp.toPx()
        val wl = (if (progress == null) 20.dp else 40.dp).toPx()
        val cy = size.height / 2
        val left = s / 2
        val right = size.width - s / 2
        val span = gap + s
        val stroke = Stroke(width = s, cap = StrokeCap.Round, join = StrokeJoin.Round)

        fun wave(x0: Float, x1: Float, a: Float) {
            if (x1 - x0 < 0.5f) return
            val p = Path()
            var x = x0
            p.moveTo(x, cy + a * sin(2 * PI.toFloat() * x / wl - phase))
            val step = 2.dp.toPx()
            while (x < x1) {
                x = min(x + step, x1)
                p.lineTo(x, cy + a * sin(2 * PI.toFloat() * x / wl - phase))
            }
            drawPath(p, active, style = stroke)
        }
        fun flat(x0: Float, x1: Float) {
            if (x1 - x0 < 0.5f) return
            drawLine(track, Offset(x0, cy), Offset(x1, cy), strokeWidth = s, cap = StrokeCap.Round)
        }

        if (progress != null) {
            val v = progress.coerceIn(0f, 1f)
            val end = left + v * (right - left)
            if (v > 0f) wave(left, end, amp * ramp(v))
            flat(if (v > 0f) end + span else left, right)
            if (v < 1f) drawCircle(active, 2.dp.toPx(), Offset(right, cy))
        } else {
            val k = sweep
            val e = if (k < 0.5f) 2 * k * k else 1 - ((-2 * k + 2) * (-2 * k + 2)) / 2
            val len = (right - left) * 0.42f
            val st = left - len + (right - left + len) * e
            val a0 = max(left, st)
            val a1 = min(right, st + len)
            if (a1 > a0) wave(a0, a1, amp)
            if (a0 - span > left) flat(left, a0 - span)
            if (a1 + span < right) flat(a1 + span, right)
            if (a1 <= a0) flat(left, right)
        }
    }
}

/** A small circular wavy spinner (indeterminate), for "working on it" rows. */
@Composable
fun WavyCircularProgress(diameter: Dp = 24.dp, modifier: Modifier = Modifier, label: String = "Working") {
    val active = MaterialTheme.colorScheme.primary
    val track = MaterialTheme.colorScheme.secondaryContainer
    val time = rememberInfiniteTransition(label = "spin")
    val t by time.animateFloat(0f, 12.6f, infiniteRepeatable(tween(12600, easing = LinearEasing)), label = "t")

    Canvas(modifier.size(diameter).semantics { contentDescription = label }) {
        val sw = 4.dp.toPx()
        val d = size.minDimension
        val amp = (if (diameter >= 40.dp) 1.6f else 1f) * density
        val c = d / 2
        val r = c - sw / 2 - amp
        val waves = max(3, ((2 * PI * r) / (15 * density)).roundToInt())
        val gapA = (4.dp.toPx() + sw) / r
        val phase = t * 2 * PI.toFloat()
        val stroke = Stroke(width = sw, cap = StrokeCap.Round, join = StrokeJoin.Round)

        fun arc(a0: Float, a1: Float, a: Float, color: androidx.compose.ui.graphics.Color) {
            if (a1 - a0 < 0.02f) return
            val steps = max(8, ((a1 - a0) / 0.05f).toInt())
            val p = Path()
            for (i in 0..steps) {
                val th = a0 + (a1 - a0) * i / steps
                val rr = r + a * sin(th * waves - phase)
                val x = c + rr * cos(th)
                val y = c + rr * sin(th)
                if (i == 0) p.moveTo(x, y) else p.lineTo(x, y)
            }
            drawPath(p, color, style = stroke)
        }

        val top = (-PI / 2).toFloat()
        val rot = (t / 1.4f) * 2 * PI.toFloat()
        val sweep = (0.18f + 0.5f * (0.5f + 0.5f * sin(t * 2.2f))) * 2 * PI.toFloat()
        val a0 = top + rot
        arc(a0, a0 + sweep, amp, active)
        if (2 * PI.toFloat() - sweep - 2 * gapA > 0.05f) arc(a0 + sweep + gapA, a0 + 2 * PI.toFloat() - gapA, 0f, track)
    }
}
