package id.rukunin.android.core.designsystem.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/**
 * Tipografi Rukunin. Untuk merender Plus Jakarta Sans lokal, letakkan berkas
 * plus_jakarta_sans_{regular,medium,semibold,bold}.ttf di res/font/ lalu ganti Family di bawah.
 */
val RukuninFontFamily = FontFamily.SansSerif

fun rukuninTypography(palette: RukuninPalette): Typography = Typography(
    headlineLarge = TextStyle(
        fontFamily = RukuninFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 24.sp,
        lineHeight = 32.sp,
        color = palette.charcoalText,
    ),
    headlineSmall = TextStyle(
        fontFamily = RukuninFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 28.sp,
        color = palette.charcoalText,
    ),
    titleLarge = TextStyle(
        fontFamily = RukuninFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 18.sp,
        lineHeight = 26.sp,
        color = palette.charcoalText,
    ),
    titleMedium = TextStyle(
        fontFamily = RukuninFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 24.sp,
        color = palette.charcoalText,
    ),
    bodyLarge = TextStyle(
        fontFamily = RukuninFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 22.sp,
        color = palette.charcoalText,
    ),
    bodyMedium = TextStyle(
        fontFamily = RukuninFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        color = palette.charcoalText,
    ),
    labelLarge = TextStyle(
        fontFamily = RukuninFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        color = palette.charcoalText,
    ),
    labelSmall = TextStyle(
        fontFamily = RukuninFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        color = palette.mutedSlate,
    ),
)

val RukuninTypography = rukuninTypography(RukuninLightPalette)
