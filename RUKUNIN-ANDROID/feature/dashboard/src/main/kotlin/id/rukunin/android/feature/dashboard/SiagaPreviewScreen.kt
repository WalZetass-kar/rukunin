package id.rukunin.android.feature.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Chat
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninCompactQuickTile
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.AuthSession

/**
 * Tampilan UI Rukunin Siaga mengikuti desain Figma Frame 2.
 * Menjelaskan dengan jujur bahwa engine audio PTT & SOS real-time akan diaktifkan di Phase 4.
 */
@Composable
fun SiagaPreviewScreen(
    session: AuthSession,
    onBackClick: () -> Unit,
) {
    val active = session.activeMembership!!
    var previewDialogFeature by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Header Row (Persis Frame 2 Figma)
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(
                    onClick = onBackClick,
                    modifier = Modifier.size(44.dp),
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                        contentDescription = "Kembali ke Beranda",
                        tint = RukuninColors.CharcoalText,
                    )
                }
                Spacer(Modifier.width(4.dp))
                Column {
                    Text(
                        text = "RuangRT Siaga",
                        style = MaterialTheme.typography.titleLarge,
                    )
                    Text(
                        text = "Komunikasi & keamanan warga",
                        style = MaterialTheme.typography.labelSmall,
                        color = RukuninColors.MutedSlate,
                    )
                }
            }

            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .background(RukuninColors.WarningAmber, CircleShape),
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = "Phase 4",
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold),
                    color = RukuninColors.WarningAmber,
                )
            }
        }

        // Grup Selector Card
        RukuninCard(contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        shape = CircleShape,
                        color = RukuninColors.PrimaryTint,
                        modifier = Modifier.size(36.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                text = active.tenantName.take(1).uppercase(),
                                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                color = RukuninColors.ForestGreen,
                            )
                        }
                    }
                    Spacer(Modifier.width(12.dp))
                    Column {
                        Text(
                            text = "Grup ${active.tenantName}",
                            style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                        )
                        Text(
                            text = "Siap diaktifkan pada Phase 4",
                            style = MaterialTheme.typography.labelSmall,
                            color = RukuninColors.MutedSlate,
                        )
                    }
                }
                Icon(
                    imageVector = Icons.Rounded.KeyboardArrowDown,
                    contentDescription = null,
                    tint = RukuninColors.MutedSlate,
                )
            }
        }

        // Dark Push-To-Talk Card (#173C35)
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            color = RukuninColors.BrandForestGreen,
        ) {
            Column(
                modifier = Modifier.padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = "PUSH-TO-TALK",
                        style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                        color = Color.White.copy(alpha = 0.72f),
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Bicara dengan warga",
                        style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                        color = Color.White,
                    )
                    Text(
                        text = "Tekan dan tahan tombol untuk berbicara",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.78f),
                    )
                }

                Spacer(Modifier.height(22.dp))

                // Concentric PTT Button (Visual Frame 2)
                Surface(
                    onClick = { previewDialogFeature = "Push-to-Talk (Walkie-Talkie)" },
                    shape = CircleShape,
                    color = Color(0xFF235247),
                    modifier = Modifier.size(164.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Surface(
                            shape = CircleShape,
                            color = Color(0xFF2E6A5C),
                            modifier = Modifier.size(134.dp),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Surface(
                                    shape = CircleShape,
                                    color = RukuninColors.BrandWhite,
                                    modifier = Modifier.size(104.dp),
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.Rounded.Mic,
                                            contentDescription = "Tombol Walkie-Talkie",
                                            tint = RukuninColors.BrandForestGreen,
                                            modifier = Modifier.size(44.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))
                Text(
                    text = "TEKAN & TAHAN",
                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                    color = Color.White,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Kanal umum • Pratinjau UI (Audio aktif di Phase 4)",
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.72f),
                )
            }
        }

        // Red Emergency SOS Banner
        Surface(
            onClick = { previewDialogFeature = "Kirim SOS Darurat" },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp),
            color = RukuninColors.BrandEmergencyRed,
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Surface(
                    shape = CircleShape,
                    color = RukuninColors.BrandWhite,
                    modifier = Modifier.size(38.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Rounded.ErrorOutline,
                            contentDescription = null,
                            tint = RukuninColors.BrandEmergencyRed,
                            modifier = Modifier.size(22.dp),
                        )
                    }
                }
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Kirim SOS Darurat",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = Color.White,
                    )
                    Text(
                        text = "Untuk keadaan darurat di lingkungan",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White.copy(alpha = 0.9f),
                    )
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                    contentDescription = null,
                    tint = Color.White,
                )
            }
        }

        // Akses Cepat Siaga (4 Kolom Sejajar)
        Text(
            text = "Akses cepat",
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            RukuninCompactQuickTile(
                label = "Chat",
                icon = Icons.AutoMirrored.Rounded.Chat,
                onClick = { previewDialogFeature = "Chat Grup Siaga" },
                modifier = Modifier.weight(1f),
            )
            RukuninCompactQuickTile(
                label = "Lokasi",
                icon = Icons.Rounded.LocationOn,
                onClick = { previewDialogFeature = "Berbagi Lokasi Ronda" },
                modifier = Modifier.weight(1f),
            )
            RukuninCompactQuickTile(
                label = "Status",
                icon = Icons.Rounded.FavoriteBorder,
                onClick = { previewDialogFeature = "Status Keselamatan Warga" },
                modifier = Modifier.weight(1f),
            )
            RukuninCompactQuickTile(
                label = "Anggota",
                icon = Icons.Rounded.Groups,
                onClick = { previewDialogFeature = "Anggota Grup Siaga" },
                modifier = Modifier.weight(1f),
            )
        }

        // Aktivitas Grup Card
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Aktivitas grup",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            )
            Text(
                text = "Pratinjau Phase 4",
                style = MaterialTheme.typography.labelSmall,
                color = RukuninColors.SecondaryGreen,
            )
        }

        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
            color = RukuninColors.PureWhite,
            border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
        ) {
            Row(
                modifier = Modifier.padding(14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Surface(
                    shape = CircleShape,
                    color = RukuninColors.PrimaryTint,
                    modifier = Modifier.size(36.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = session.user.fullName.take(1).uppercase(),
                            style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                            color = RukuninColors.ForestGreen,
                        )
                    }
                }
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(
                        text = "Modul Siaga siap diaktifkan pada Phase 4",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                    )
                    Text(
                        text = "Koneksi WebSocket suara PTT & GPS real-time belum dijalankan.",
                        style = MaterialTheme.typography.labelSmall,
                        color = RukuninColors.MutedSlate,
                    )
                }
            }
        }
    }

    previewDialogFeature?.let { featureName ->
        AlertDialog(
            onDismissRequest = { previewDialogFeature = null },
            title = { Text(featureName) },
            text = {
                Text(
                    "Desain antarmuka $featureName sudah terpasang sesuai Figma Anda. Mesin koneksi suara real-time, GPS, dan sinyal SOS ke backend akan diaktifkan penuh saat kita melanjutkan ke Phase 4.",
                )
            },
            confirmButton = {
                TextButton(onClick = { previewDialogFeature = null }) { Text("Mengerti") }
            },
        )
    }
}
