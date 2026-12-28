package id.rukunin.android.feature.profile

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Cancel
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.HourglassTop
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.common.MoneyFormatter
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninListSkeleton
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.JoinRequestSummary
import id.rukunin.android.domain.model.UserRole
import java.util.Locale

private enum class RtMgmtTab { JOIN_REQUESTS, INVITATIONS, FEE_TYPES }

@Composable
fun RtManagementContent(
    session: AuthSession,
    viewModel: RtManagementViewModel = hiltViewModel(),
) {
    val active = session.activeMembership!!
    val canApprove = active.role == UserRole.RT_CHAIR
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current

    var selectedTab by remember { mutableStateOf(RtMgmtTab.JOIN_REQUESTS) }
    var rejectTarget by remember { mutableStateOf<JoinRequestSummary?>(null) }
    var rejectReason by remember { mutableStateOf("Data warga tidak sesuai wilayah RT.") }
    var copiedMessage by remember { mutableStateOf<String?>(null) }

    var showFeeDialog by remember { mutableStateOf(false) }
    var feeName by remember { mutableStateOf("") }
    var feeAmount by remember { mutableStateOf("") }
    var feeDueDay by remember { mutableStateOf("10") }
    var selectedAccountId by remember { mutableStateOf("") }

    LaunchedEffect(active.tenantId) {
        viewModel.load()
    }

    LaunchedEffect(state.cashAccounts) {
        if (selectedAccountId.isBlank() && state.cashAccounts.isNotEmpty()) {
            selectedAccountId = state.cashAccounts.first().id
        }
    }

    val pendingCount = state.joinRequests.count { it.status == "pending" }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(active.tenantName, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
                Text("Persetujuan gabung warga, kode undangan, & tarif iuran RT", style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
            }
            IconButton(onClick = viewModel::load) {
                Icon(Icons.Rounded.Refresh, contentDescription = "Muat ulang", tint = RukuninColors.ForestGreen)
            }
        }

        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            FilterChip(
                selected = selectedTab == RtMgmtTab.JOIN_REQUESTS,
                onClick = { selectedTab = RtMgmtTab.JOIN_REQUESTS },
                label = { Text("Pengajuan (${pendingCount})") },
            )
            FilterChip(
                selected = selectedTab == RtMgmtTab.INVITATIONS,
                onClick = { selectedTab = RtMgmtTab.INVITATIONS },
                label = { Text("Undangan (${state.invitations.size})") },
            )
            FilterChip(
                selected = selectedTab == RtMgmtTab.FEE_TYPES,
                onClick = { selectedTab = RtMgmtTab.FEE_TYPES },
                label = { Text("Jenis Iuran (${state.feeTypes.size})") },
            )
        }

        state.errorMessage?.let {
            RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
                Text(it, color = RukuninColors.EmergencyRedDark, style = MaterialTheme.typography.bodySmall)
            }
        }
        (copiedMessage ?: state.successMessage)?.let {
            RukuninCard(borderColor = RukuninColors.SecondaryGreen, containerColor = RukuninColors.PrimaryTint) {
                Text(it, color = RukuninColors.ForestGreen, style = MaterialTheme.typography.bodySmall)
            }
        }

        if (state.isLoading && state.joinRequests.isEmpty() && state.invitations.isEmpty() && state.feeTypes.isEmpty()) {
            RukuninListSkeleton(cardCount = 3)
            return@Column
        }

        when (selectedTab) {
            RtMgmtTab.JOIN_REQUESTS -> {
                if (state.joinRequests.isEmpty()) {
                    RukuninCard {
                        Text("Belum ada pengajuan warga yang masuk.", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
                    }
                } else {
                    state.joinRequests.forEach { jr ->
                        val isPending = jr.status == "pending"
                        RukuninCard(
                            borderColor = if (isPending) RukuninColors.WarningAmber.copy(alpha = 0.5f) else RukuninColors.HairlineBorder,
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(jr.fullName.ifBlank { "Calon Warga" }, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold), modifier = Modifier.weight(1f))
                                RukuninStatusChip(
                                    label = when (jr.status) {
                                        "approved" -> "Disetujui"
                                        "rejected" -> "Ditolak"
                                        else -> "Menunggu"
                                    },
                                    icon = when (jr.status) {
                                        "approved" -> Icons.Rounded.CheckCircle
                                        "rejected" -> Icons.Rounded.Cancel
                                        else -> Icons.Rounded.HourglassTop
                                    },
                                    containerColor = when (jr.status) {
                                        "approved" -> RukuninColors.PrimaryTint
                                        "rejected" -> RukuninColors.EmergencyTint
                                        else -> RukuninColors.WarningTint
                                    },
                                    contentColor = when (jr.status) {
                                        "approved" -> RukuninColors.SecondaryGreen
                                        "rejected" -> RukuninColors.EmergencyRedDark
                                        else -> RukuninColors.WarningAmber
                                    },
                                )
                            }
                            Spacer(Modifier.height(6.dp))
                            val meta = listOfNotNull(
                                jr.requestedHouseCode?.let { "Blok/Rumah: $it" },
                                jr.phone?.let { "HP: $it" },
                            ).joinToString(" • ")
                            if (meta.isNotBlank()) {
                                Text(meta, style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                            }
                            jr.requestedAddressDetail?.takeIf { it.isNotBlank() }?.let { addr ->
                                Text(addr, style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                            }
                            jr.note?.takeIf { it.isNotBlank() }?.let { note ->
                                Spacer(Modifier.height(4.dp))
                                Text("Catatan: $note", style = MaterialTheme.typography.labelSmall, color = RukuninColors.CharcoalText)
                            }
                            if (jr.latitude != null && jr.longitude != null) {
                                Spacer(Modifier.height(8.dp))
                                RukuninSecondaryButton(
                                    text = String.format(Locale.US, "Lihat Pin Lokasi (%.4f, %.4f)", jr.latitude, jr.longitude),
                                    onClick = {
                                        val uri = Uri.parse("https://www.google.com/maps?q=${jr.latitude},${jr.longitude}")
                                        context.startActivity(Intent(Intent.ACTION_VIEW, uri))
                                    },
                                )
                            }
                            if (isPending && canApprove) {
                                Spacer(Modifier.height(10.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    RukuninPrimaryButton(
                                        text = "Setujui",
                                        isLoading = state.isSubmitting,
                                        onClick = { viewModel.approveJoinRequest(jr.id) },
                                        modifier = Modifier.weight(1f),
                                    )
                                    RukuninSecondaryButton(
                                        text = "Tolak",
                                        enabled = !state.isSubmitting,
                                        onClick = {
                                            rejectTarget = jr
                                            rejectReason = "Data warga tidak sesuai wilayah RT."
                                        },
                                        modifier = Modifier.weight(1f),
                                    )
                                }
                            } else if (isPending) {
                                Spacer(Modifier.height(6.dp))
                                Text("Persetujuan akun warga hanya dapat dilakukan Ketua RT.", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                            }
                        }
                    }
                }
            }

            RtMgmtTab.INVITATIONS -> {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    RukuninPrimaryButton(
                        text = "Buat Kode Warga",
                        isLoading = state.isSubmitting,
                        onClick = { viewModel.createInvitation(purpose = "resident_join", assignedRole = "resident") },
                        modifier = Modifier.weight(1f),
                    )
                    RukuninSecondaryButton(
                        text = "Buat Kode Staf",
                        enabled = !state.isSubmitting,
                        onClick = { viewModel.createInvitation(purpose = "staff_join", assignedRole = "staff") },
                        modifier = Modifier.weight(1f),
                    )
                }

                if (state.invitations.isEmpty()) {
                    RukuninCard {
                        Text("Belum ada kode undangan aktif.", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
                    }
                } else {
                    state.invitations.forEach { inv ->
                        val isRevoked = !inv.revokedAt.isNullOrBlank()
                        RukuninCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Icon(Icons.Rounded.QrCode2, contentDescription = null, tint = RukuninColors.ForestGreen)
                                    Column {
                                        Text(inv.inviteCode, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
                                        Text(
                                            text = "${if (inv.purpose == "staff_join") "Undangan Pengurus" else "Undangan Warga"} (${inv.usedCount}/${inv.maxUses})",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = RukuninColors.MutedSlate,
                                        )
                                    }
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = {
                                            val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                            cm.setPrimaryClip(ClipData.newPlainText("Kode Undangan RT", inv.inviteCode))
                                            copiedMessage = "Kode ${inv.inviteCode} disalin ke clipboard."
                                        },
                                    ) {
                                        Icon(Icons.Rounded.ContentCopy, contentDescription = "Salin kode", tint = RukuninColors.ForestGreen, modifier = Modifier.size(18.dp))
                                    }
                                    if (!isRevoked && canApprove) {
                                        TextButton(onClick = { viewModel.revokeInvitation(inv.id) }) {
                                            Text("Cabut", color = RukuninColors.EmergencyRed)
                                        }
                                    }
                                }
                            }
                            if (isRevoked) {
                                Text("Status: Dicabut", style = MaterialTheme.typography.labelSmall, color = RukuninColors.EmergencyRed)
                            }
                        }
                    }
                }
            }

            RtMgmtTab.FEE_TYPES -> {
                RukuninPrimaryButton(
                    text = "Tambah Jenis Iuran RT",
                    onClick = { showFeeDialog = true },
                )
                if (state.feeTypes.isEmpty()) {
                    RukuninCard {
                        Text("Belum ada tarif iuran terdaftar.", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
                    }
                } else {
                    state.feeTypes.forEach { ft ->
                        RukuninCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(ft.name, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold))
                                    Text(
                                        text = "${MoneyFormatter.formatIdr(ft.amount)} / bulan • Jatuh tempo tgl ${ft.dueDay}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = RukuninColors.SecondaryGreen,
                                    )
                                    ft.cashAccountName?.let {
                                        Text("Kas tujuan: $it", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                                    }
                                }
                                TextButton(
                                    enabled = !state.isSubmitting,
                                    onClick = { viewModel.toggleFeeTypeActive(ft) },
                                ) {
                                    Text(
                                        text = if (ft.isActive) "Nonaktifkan" else "Aktifkan",
                                        color = if (ft.isActive) RukuninColors.WarningAmber else RukuninColors.SecondaryGreen,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    rejectTarget?.let { jr ->
        AlertDialog(
            onDismissRequest = { rejectTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Tolak ${jr.fullName}?") },
            text = {
                RukuninTextField(
                    value = rejectReason,
                    onValueChange = { rejectReason = it },
                    label = "Alasan penolakan",
                    singleLine = false,
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.rejectJoinRequest(jr.id, rejectReason)
                        rejectTarget = null
                    },
                ) { Text("Tolak", color = RukuninColors.EmergencyRed) }
            },
            dismissButton = {
                TextButton(onClick = { rejectTarget = null }) { Text("Batal") }
            },
        )
    }

    if (showFeeDialog) {
        AlertDialog(
            onDismissRequest = { showFeeDialog = false },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Tambah Jenis Iuran") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    RukuninTextField(
                        value = feeName,
                        onValueChange = { feeName = it },
                        label = "Nama Iuran *",
                        placeholder = "Misal: Iuran Keamanan & Sampah",
                    )
                    RukuninTextField(
                        value = feeAmount,
                        onValueChange = { feeAmount = it.filter(Char::isDigit) },
                        label = "Nominal (Rp) *",
                        placeholder = "50000",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    )
                    RukuninTextField(
                        value = feeDueDay,
                        onValueChange = { feeDueDay = it.filter(Char::isDigit).take(2) },
                        label = "Tanggal Jatuh Tempo (1-28)",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    )
                    if (state.cashAccounts.isNotEmpty()) {
                        Text("Akun Kas Tujuan", style = MaterialTheme.typography.labelMedium)
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            state.cashAccounts.forEach { acc ->
                                FilterChip(
                                    selected = selectedAccountId == acc.id,
                                    onClick = { selectedAccountId = acc.id },
                                    label = { Text(acc.name) },
                                )
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.createFeeType(
                            cashAccountId = selectedAccountId,
                            name = feeName,
                            amount = feeAmount,
                            dueDay = feeDueDay.toIntOrNull() ?: 10,
                        )
                        feeName = ""
                        feeAmount = ""
                        showFeeDialog = false
                    },
                ) { Text("Simpan") }
            },
            dismissButton = {
                TextButton(onClick = { showFeeDialog = false }) { Text("Batal") }
            },
        )
    }
}
