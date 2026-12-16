package id.rukunin.android.core.designsystem.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

val LocalRukuninBaseOrigin = staticCompositionLocalOf { "" }

private val RukuninLightScheme = lightColorScheme(
    primary = RukuninColors.BrandForestGreen,
    onPrimary = RukuninColors.BrandWhite,
    primaryContainer = RukuninLightPalette.primaryTint,
    onPrimaryContainer = RukuninLightPalette.forestGreen,
    secondary = RukuninColors.BrandSecondaryGreen,
    onSecondary = RukuninColors.BrandWhite,
    secondaryContainer = RukuninLightPalette.primaryTint,
    onSecondaryContainer = RukuninLightPalette.forestGreen,
    background = RukuninLightPalette.offWhiteBg,
    onBackground = RukuninLightPalette.charcoalText,
    surface = RukuninLightPalette.pureWhite,
    onSurface = RukuninLightPalette.charcoalText,
    surfaceVariant = RukuninLightPalette.offWhiteBg,
    onSurfaceVariant = RukuninLightPalette.mutedSlate,
    outline = RukuninLightPalette.hairlineBorder,
    error = RukuninColors.BrandEmergencyRed,
    onError = RukuninColors.BrandWhite,
    errorContainer = RukuninLightPalette.emergencyTint,
    onErrorContainer = RukuninLightPalette.emergencyRedDark,
)

private val RukuninDarkScheme = darkColorScheme(
    primary = Color(0xFF3E9B7B),
    onPrimary = Color(0xFF0A1612),
    primaryContainer = Color(0xFF173C35),
    onPrimaryContainer = Color(0xFFC8E6DC),
    secondary = RukuninColors.BrandSecondaryGreen,
    onSecondary = RukuninColors.BrandWhite,
    secondaryContainer = Color(0xFF1B3B31),
    onSecondaryContainer = Color(0xFFC8E6DC),
    background = RukuninDarkPalette.offWhiteBg,
    onBackground = RukuninDarkPalette.charcoalText,
    surface = RukuninDarkPalette.pureWhite,
    onSurface = RukuninDarkPalette.charcoalText,
    surfaceVariant = Color(0xFF1E2C28),
    onSurfaceVariant = RukuninDarkPalette.mutedSlate,
    outline = RukuninDarkPalette.hairlineBorder,
    error = RukuninDarkPalette.emergencyRed,
    onError = Color(0xFF450A0A),
    errorContainer = RukuninDarkPalette.emergencyTint,
    onErrorContainer = RukuninDarkPalette.emergencyRedDark,
)

@Composable
fun RukuninTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    baseOrigin: String = "",
    content: @Composable () -> Unit,
) {
    val palette = if (darkTheme) RukuninDarkPalette else RukuninLightPalette
    CompositionLocalProvider(
        LocalRukuninPalette provides palette,
        LocalRukuninBaseOrigin provides baseOrigin,
    ) {
        MaterialTheme(
            colorScheme = if (darkTheme) RukuninDarkScheme else RukuninLightScheme,
            typography = rukuninTypography(palette),
            content = content,
        )
    }
}
