package id.rukunin.android.core.designsystem.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

@Immutable
data class RukuninPalette(
    val forestGreen: Color,
    val secondaryGreen: Color,
    val offWhiteBg: Color,
    val pureWhite: Color,
    val charcoalText: Color,
    val mutedSlate: Color,
    val hairlineBorder: Color,
    val primaryTint: Color,
    val emergencyRed: Color,
    val emergencyRedDark: Color,
    val emergencyTint: Color,
    val warningAmber: Color,
    val warningTint: Color,
    val infoBlue: Color,
    val infoTint: Color,
)

val RukuninLightPalette = RukuninPalette(
    forestGreen = Color(0xFF0E3B2E),
    secondaryGreen = Color(0xFF2E7D5B),
    offWhiteBg = Color(0xFFF2FAF6),
    pureWhite = Color(0xFFFFFFFF),
    charcoalText = Color(0xFF071D16),
    mutedSlate = Color(0xFF3E5E52),
    hairlineBorder = Color(0xFFCFEBD9),
    primaryTint = Color(0xFFD6F7E8),
    emergencyRed = Color(0xFFDC2626),
    emergencyRedDark = Color(0xFF991B1B),
    emergencyTint = Color(0xFFFEF2F2),
    warningAmber = Color(0xFFB45309),
    warningTint = Color(0xFFFEF3C7),
    infoBlue = Color(0xFF1D4ED8),
    infoTint = Color(0xFFDBEAFE),
)

val RukuninDarkPalette = RukuninPalette(
    forestGreen = Color(0xFF5EBE97),
    secondaryGreen = Color(0xFFD6F7E8),
    offWhiteBg = Color(0xFF071D16),
    pureWhite = Color(0xFF0C2920),
    charcoalText = Color(0xFFEAFBF3),
    mutedSlate = Color(0xFF9BCAB6),
    hairlineBorder = Color(0xFF174D38),
    primaryTint = Color(0xFF0E3B2E),
    emergencyRed = Color(0xFFF87171),
    emergencyRedDark = Color(0xFFFCA5A5),
    emergencyTint = Color(0xFF3B1515),
    warningAmber = Color(0xFFFCD34D),
    warningTint = Color(0xFF3B2B10),
    infoBlue = Color(0xFF93C5FD),
    infoTint = Color(0xFF172B47),
)

val LocalRukuninPalette = staticCompositionLocalOf { RukuninLightPalette }

object RukuninColors {
    // Fixed brand surfaces (01. Midnight Emerald — always pair with BrandWhite text/icons)
    val BrandForestGreen = Color(0xFF0E3B2E)
    val BrandSecondaryGreen = Color(0xFF2E7D5B)
    val BrandWhite = Color(0xFFFFFFFF)
    val BrandEmergencyRed = Color(0xFFDC2626)

    // Theme-adaptive semantic colors
    val ForestGreen: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.forestGreen

    val SecondaryGreen: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.secondaryGreen

    val OffWhiteBg: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.offWhiteBg

    val PureWhite: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.pureWhite

    val CharcoalText: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.charcoalText

    val MutedSlate: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.mutedSlate

    val HairlineBorder: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.hairlineBorder

    val PrimaryTint: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.primaryTint

    // Rukunin Siaga & Status
    val EmergencyRed: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.emergencyRed

    val EmergencyRedDark: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.emergencyRedDark

    val EmergencyTint: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.emergencyTint

    val WarningAmber: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.warningAmber

    val WarningTint: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.warningTint

    val InfoBlue: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.infoBlue

    val InfoTint: Color
        @Composable @ReadOnlyComposable get() = LocalRukuninPalette.current.infoTint
}
