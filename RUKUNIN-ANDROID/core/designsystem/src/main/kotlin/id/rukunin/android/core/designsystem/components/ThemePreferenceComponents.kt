package id.rukunin.android.core.designsystem.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.BrightnessAuto
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import id.rukunin.android.core.designsystem.theme.RukuninColors

private data class ThemeModeOption(
    val value: String,
    val label: String,
    val icon: ImageVector,
)

private val themeModeOptions = listOf(
    ThemeModeOption(value = "system", label = "Sistem", icon = Icons.Rounded.BrightnessAuto),
    ThemeModeOption(value = "light", label = "Terang", icon = Icons.Rounded.LightMode),
    ThemeModeOption(value = "dark", label = "Gelap", icon = Icons.Rounded.DarkMode),
)

@Composable
fun RukuninThemeToggleIconButton(
    isDarkTheme: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = RukuninColors.PureWhite,
        border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
        modifier = modifier.size(40.dp),
    ) {
        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = if (isDarkTheme) Icons.Rounded.LightMode else Icons.Rounded.DarkMode,
                contentDescription = if (isDarkTheme) "Beralih ke mode terang" else "Beralih ke mode gelap",
                tint = if (isDarkTheme) RukuninColors.WarningAmber else RukuninColors.ForestGreen,
                modifier = Modifier.size(20.dp),
            )
        }
    }
}

@Composable
fun RukuninAppearanceCard(
    isDarkTheme: Boolean,
    themeMode: String,
    onSelectThemeMode: (String) -> Unit,
    onToggleDarkLight: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val activeSubtitle = when (themeMode) {
        "dark" -> "Mode gelap aktif secara manual"
        "light" -> "Mode terang aktif secara manual"
        else -> "Mengikuti perangkat (${if (isDarkTheme) "Gelap" else "Terang"})"
    }

    RukuninCard(
        modifier = modifier,
        contentPadding = PaddingValues(16.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Surface(
                    modifier = Modifier.size(40.dp),
                    shape = RoundedCornerShape(10.dp),
                    color = RukuninColors.PrimaryTint,
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = if (isDarkTheme) Icons.Rounded.DarkMode else Icons.Rounded.LightMode,
                            contentDescription = null,
                            tint = RukuninColors.ForestGreen,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Text(
                        text = "Mode Gelap / Terang",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                        color = RukuninColors.CharcoalText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        text = activeSubtitle,
                        style = MaterialTheme.typography.bodySmall,
                        color = RukuninColors.MutedSlate,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                Switch(
                    checked = isDarkTheme,
                    onCheckedChange = { onToggleDarkLight() },
                    colors = SwitchDefaults.colors(
                        checkedThumbColor = RukuninColors.BrandWhite,
                        checkedTrackColor = RukuninColors.BrandSecondaryGreen,
                        checkedBorderColor = RukuninColors.BrandSecondaryGreen,
                        uncheckedThumbColor = RukuninColors.MutedSlate,
                        uncheckedTrackColor = RukuninColors.OffWhiteBg,
                        uncheckedBorderColor = RukuninColors.HairlineBorder,
                    ),
                )
            }

            HorizontalDivider(thickness = 1.dp, color = RukuninColors.HairlineBorder)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                themeModeOptions.forEach { option ->
                    val selected = themeMode == option.value ||
                        (themeMode !in setOf("light", "dark") && option.value == "system")
                    Surface(
                        onClick = { onSelectThemeMode(option.value) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(10.dp),
                        color = if (selected) RukuninColors.BrandForestGreen else RukuninColors.OffWhiteBg,
                        border = BorderStroke(
                            width = 1.dp,
                            color = if (selected) {
                                if (isDarkTheme) RukuninColors.ForestGreen else RukuninColors.BrandForestGreen
                            } else {
                                RukuninColors.HairlineBorder
                            },
                        ),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 8.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                imageVector = option.icon,
                                contentDescription = null,
                                tint = if (selected) RukuninColors.BrandWhite else RukuninColors.MutedSlate,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = option.label,
                                modifier = Modifier.padding(start = 6.dp),
                                style = MaterialTheme.typography.labelMedium.copy(
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                ),
                                color = if (selected) RukuninColors.BrandWhite else RukuninColors.CharcoalText,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }
            }
        }
    }
}
