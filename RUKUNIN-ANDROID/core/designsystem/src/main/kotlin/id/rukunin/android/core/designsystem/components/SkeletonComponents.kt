package id.rukunin.android.core.designsystem.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

@Composable
fun rememberShimmerBrush(): Brush {
    val transition = rememberInfiniteTransition(label = "rukunin_shimmer")
    val progress by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1200f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1150, easing = LinearEasing),
            repeatMode = RepeatMode.Restart,
        ),
        label = "shimmer_offset",
    )
    return Brush.linearGradient(
        colors = listOf(
            Color(0xFFE6ECE8),
            Color(0xFFF3F6F4),
            Color(0xFFE6ECE8),
        ),
        start = Offset(progress - 350f, 0f),
        end = Offset(progress, 260f),
    )
}

@Composable
fun SkeletonBlock(
    brush: Brush,
    height: Dp,
    modifier: Modifier = Modifier,
    widthFraction: Float = 1f,
    shape: Shape = RoundedCornerShape(8.dp),
) {
    Box(
        modifier = modifier
            .fillMaxWidth(widthFraction)
            .height(height)
            .clip(shape)
            .background(brush),
    )
}

@Composable
fun RukuninSessionRestoreSkeleton(modifier: Modifier = Modifier) {
    val brush = rememberShimmerBrush()
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(horizontal = 20.dp, vertical = 28.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        SkeletonBlock(brush = brush, height = 28.dp, widthFraction = 0.48f)
        SkeletonBlock(brush = brush, height = 16.dp, widthFraction = 0.65f)
        Spacer(Modifier.height(4.dp))
        RukuninCard {
            SkeletonBlock(brush = brush, height = 20.dp, widthFraction = 0.42f)
            Spacer(Modifier.height(12.dp))
            SkeletonBlock(brush = brush, height = 44.dp, widthFraction = 0.72f)
            Spacer(Modifier.height(12.dp))
            SkeletonBlock(brush = brush, height = 14.dp, widthFraction = 0.9f)
        }
        RukuninCard {
            SkeletonBlock(brush = brush, height = 18.dp, widthFraction = 0.55f)
            Spacer(Modifier.height(12.dp))
            SkeletonBlock(brush = brush, height = 48.dp)
            Spacer(Modifier.height(10.dp))
            SkeletonBlock(brush = brush, height = 48.dp)
        }
    }
}

@Composable
fun RukuninDashboardSkeleton(modifier: Modifier = Modifier) {
    val brush = rememberShimmerBrush()
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Hero dark balance card skeleton
        RukuninCard {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                SkeletonBlock(brush = brush, height = 14.dp, widthFraction = 0.42f)
                SkeletonBlock(brush = brush, height = 22.dp, widthFraction = 0.24f, shape = RoundedCornerShape(999.dp))
            }
            Spacer(Modifier.height(10.dp))
            SkeletonBlock(brush = brush, height = 34.dp, widthFraction = 0.62f)
            Spacer(Modifier.height(14.dp))
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                SkeletonBlock(brush = brush, height = 34.dp, modifier = Modifier.weight(1f))
                SkeletonBlock(brush = brush, height = 34.dp, modifier = Modifier.weight(1f))
            }
        }

        // Siaga banner card skeleton
        RukuninCard {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                SkeletonBlock(brush = brush, height = 56.dp, widthFraction = 0.18f, shape = RoundedCornerShape(12.dp))
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    SkeletonBlock(brush = brush, height = 18.dp, widthFraction = 0.55f)
                    SkeletonBlock(brush = brush, height = 13.dp, widthFraction = 0.78f)
                    SkeletonBlock(brush = brush, height = 18.dp, widthFraction = 0.42f, shape = RoundedCornerShape(999.dp))
                }
            }
        }

        // 2x2 Quick Action grid skeleton matching Menu Cepat Warga
        SkeletonBlock(brush = brush, height = 16.dp, widthFraction = 0.36f)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            repeat(2) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    repeat(2) {
                        RukuninCard(
                            modifier = Modifier.weight(1f),
                            contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp),
                        ) {
                            SkeletonBlock(brush = brush, height = 34.dp, widthFraction = 0.28f, shape = RoundedCornerShape(10.dp))
                            Spacer(Modifier.height(10.dp))
                            SkeletonBlock(brush = brush, height = 14.dp, widthFraction = 0.72f)
                            Spacer(Modifier.height(6.dp))
                            SkeletonBlock(brush = brush, height = 11.dp, widthFraction = 0.56f)
                        }
                    }
                }
            }
        }

        // Recent Activity card skeleton
        RukuninCard {
            SkeletonBlock(brush = brush, height = 18.dp, widthFraction = 0.45f)
            Spacer(Modifier.height(14.dp))
            SkeletonBlock(brush = brush, height = 20.dp)
            Spacer(Modifier.height(12.dp))
            SkeletonBlock(brush = brush, height = 20.dp, widthFraction = 0.88f)
        }
    }
}

@Composable
fun RukuninListSkeleton(
    cardCount: Int = 4,
    modifier: Modifier = Modifier,
) {
    val brush = rememberShimmerBrush()
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        repeat(cardCount) { idx ->
            RukuninCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    SkeletonBlock(
                        brush = brush,
                        height = 22.dp,
                        widthFraction = if (idx % 2 == 0) 0.34f else 0.42f,
                        shape = RoundedCornerShape(999.dp),
                    )
                    SkeletonBlock(brush = brush, height = 18.dp, widthFraction = 0.35f)
                }
                Spacer(Modifier.height(12.dp))
                SkeletonBlock(brush = brush, height = 16.dp, widthFraction = 0.86f)
                Spacer(Modifier.height(8.dp))
                SkeletonBlock(brush = brush, height = 14.dp, widthFraction = 0.58f)
            }
        }
    }
}
