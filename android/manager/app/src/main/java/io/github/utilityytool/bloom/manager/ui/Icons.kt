package io.github.utilityytool.bloom.manager.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

// Bloom's line icons (24 × 24, 1.8 stroke, round ends), the same shapes as in the designs.
// Tint them with Icon(tint = …); the stroke colour here is only a placeholder.
private fun line(vararg paths: String, width: Float = 1.8f): ImageVector {
    val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
    for (d in paths) {
        b.addPath(
            pathData = addPathNodes(d),
            fill = null,
            stroke = SolidColor(Color.Black),
            strokeLineWidth = width,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        )
    }
    return b.build()
}

object BloomIcons {
    val Repair = line("M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4")
    val Download = line("M12 4v11M7 10l5 5 5-5M5 20h14")
    val Remove = line("M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13")
    val Chevron = line("M9 6l6 6-6 6")
    val Back = line("M15 5l-7 7 7 7")
    val Phone = line("M7 3h10v18H7zM11 18h2")
    val Shield = line("M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6l7-3Z")
    val Check = line("M5 12.5l4.5 4.5L19 7.5", width = 2.4f)
    val Settings = line(
        "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
        "M19.4 13.5l1.6 1.2-1.8 3.1-1.9-.7a7 7 0 0 1-1.7 1l-.3 2H10.7l-.3-2a7 7 0 0 1-1.7-1l-1.9.7-1.8-3.1 1.6-1.2a7 7 0 0 1 0-2l-1.6-1.2 1.8-3.1 1.9.7a7 7 0 0 1 1.7-1l.3-2h3.6l.3 2a7 7 0 0 1 1.7 1l1.9-.7 1.8 3.1-1.6 1.2a7 7 0 0 1 0 2Z",
    )
}
