package id.rukunin.android.feature.siaga.dashboard

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.LocationOff
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninSubScreenTopBar
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.EmergencyType
import id.rukunin.android.domain.model.MemberLocation
import id.rukunin.android.domain.model.MemberSafetyStatus
import id.rukunin.android.domain.model.SafetyStatusType
import id.rukunin.android.domain.model.SiagaChatMessage
import id.rukunin.android.domain.model.SiagaGroupMember
import id.rukunin.android.domain.model.SosAlert
import java.util.Locale

@Composable
internal fun SiagaChatView(
    groupName: String,
    currentUserId: String,
    messages: List<SiagaChatMessage>,
    isSubmitting: Boolean,
    error: String?,
    feedback: String?,
    onSendMessage: (String) -> Unit,
    onShareLocationChat: () -> Unit,
    onRefreshChat: () -> Unit,
    onBackClick: () -> Unit,
) {
    var draft by remember { mutableStateOf("") }
    val listState = rememberLazyListState()

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.size - 1)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(RukuninColors.OffWhiteBg)
            .imePadding(),
    ) {
        Surface(color = RukuninColors.PureWhite) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                RukuninSubScreenTopBar(
                    title = "Chat • $groupName",
                    onBackClick = onBackClick,
                    modifier = Modifier.weight(1f),
                )
                IconButton(onClick = onRefreshChat, enabled = !isSubmitting) {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Muat ulang chat",
                        tint = RukuninColors.ForestGreen,
                    )
                }
            }
        }

        if (!error.isNullOrBlank()) {
            BannerNotice(text = error, isError = true)
        } else if (!feedback.isNullOrBlank()) {
            BannerNotice(text = feedback, isError = false)
        }

        LazyColumn(
            state = listState,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
            contentPadding = PaddingValues(vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (messages.isEmpty()) {
                item {
                    RukuninCard {
                        Text(
                            text = "Belum ada pesan di grup ini. Mulai koordinasi warga sekarang.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = RukuninColors.MutedSlate,
                        )
                    }
                }
            }
            items(messages, key = { "${it.id}_${it.clientMessageId}" }) { msg ->
                val isMine = msg.senderUserId == currentUserId && currentUserId.isNotBlank()
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = if (isMine) Arrangement.End else Arrangement.Start,
                ) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = if (isMine) RukuninColors.BrandForestGreen else RukuninColors.PureWhite,
                        border = if (isMine) null else BorderStroke(1.dp, RukuninColors.HairlineBorder),
                        modifier = Modifier.fillMaxWidth(0.84f),
                    ) {
                        Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp)) {
                            if (!isMine) {
                                Text(
                                    text = msg.senderName,
                                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                    color = RukuninColors.SecondaryGreen,
                                )
                                Spacer(Modifier.height(2.dp))
                            }
                            Text(
                                text = msg.content,
                                style = MaterialTheme.typography.bodyMedium,
                                color = if (isMine) RukuninColors.BrandWhite else RukuninColors.CharcoalText,
                            )
                            Spacer(Modifier.height(4.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.End,
                            ) {
                                val statusText = when (msg.deliveryStatus) {
                                    "queued_local" -> "Antrean lokal"
                                    else -> msg.originCreatedAt.takeLast(9).take(5).ifBlank { "Terkirim" }
                                }
                                Text(
                                    text = statusText,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (isMine) RukuninColors.BrandWhite.copy(alpha = 0.72f) else RukuninColors.MutedSlate,
                                )
                            }
                        }
                    }
                }
            }
        }

        HorizontalDivider(thickness = 1.dp, color = RukuninColors.HairlineBorder)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(RukuninColors.PureWhite)
                .padding(horizontal = 10.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            IconButton(
                onClick = onShareLocationChat,
                enabled = !isSubmitting,
                modifier = Modifier.size(40.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.LocationOn,
                    contentDescription = "Kirim titik lokasi",
                    tint = RukuninColors.SecondaryGreen,
                )
            }
            OutlinedTextField(
                value = draft,
                onValueChange = { draft = it },
                placeholder = { Text("Tulis pesan koordinasi...", color = RukuninColors.MutedSlate) },
                modifier = Modifier.weight(1f),
                maxLines = 3,
                shape = RoundedCornerShape(12.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedTextColor = RukuninColors.CharcoalText,
                    unfocusedTextColor = RukuninColors.CharcoalText,
                    cursorColor = RukuninColors.ForestGreen,
                    focusedBorderColor = RukuninColors.ForestGreen,
                    unfocusedBorderColor = RukuninColors.HairlineBorder,
                    focusedContainerColor = RukuninColors.OffWhiteBg,
                    unfocusedContainerColor = RukuninColors.OffWhiteBg,
                ),
            )
            Surface(
                onClick = {
                    val clean = draft.trim()
                    if (clean.isNotEmpty() && !isSubmitting) {
                        draft = ""
                        onSendMessage(clean)
                    }
                },
                shape = CircleShape,
                color = RukuninColors.BrandForestGreen,
                modifier = Modifier.size(48.dp),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.Send,
                        contentDescription = "Kirim pesan",
                        tint = RukuninColors.BrandWhite,
                    )
                }
            }
        }
    }
}

@Composable
internal fun SiagaSosView(
    groupName: String,
    alerts: List<SosAlert>,
    hasLocationPermission: Boolean,
    isSubmitting: Boolean,
    error: String?,
    feedback: String?,
    onRequestLocationPermission: () -> Unit,
    onTriggerSos: (EmergencyType, String, String?) -> Unit,
    onRespondSos: (sosId: String, responseType: String) -> Unit,
    onResolveSos: (sosId: String) -> Unit,
    onBackClick: () -> Unit,
) {
    var selectedType by remember { mutableStateOf(EmergencyType.CRIME_SECURITY) }
    var customTitle by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var confirmDialogOpen by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxSize()) {
        RukuninSubScreenTopBar(title = "SOS Darurat • $groupName", onBackClick = onBackClick)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            if (!error.isNullOrBlank()) BannerNotice(text = error, isError = true)
            if (!feedback.isNullOrBlank()) BannerNotice(text = feedback, isError = false)

            if (!hasLocationPermission) {
                RukuninCard(
                    containerColor = RukuninColors.WarningTint,
                    borderColor = RukuninColors.WarningAmber.copy(alpha = 0.4f),
                ) {
                    Text(
                        text = "Lokasi GPS belum diizinkan",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RukuninColors.WarningAmber,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Izinkan akses lokasi agar titik kejadian SOS dapat dilihat petugas atau warga terdekat.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RukuninColors.CharcoalText,
                    )
                    Spacer(Modifier.height(8.dp))
                    RukuninSecondaryButton(text = "Izinkan Akses Lokasi", onClick = onRequestLocationPermission)
                }
            }

            RukuninCard(borderColor = RukuninColors.EmergencyRed.copy(alpha = 0.4f)) {
                Text(
                    text = "Kirim Sinyal Darurat",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.EmergencyRed,
                )
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    EmergencyType.entries.forEach { type ->
                        FilterChip(
                            selected = selectedType == type,
                            onClick = { selectedType = type },
                            label = { Text(type.labelId) },
                        )
                    }
                }
                Spacer(Modifier.height(8.dp))
                RukuninTextField(
                    value = customTitle,
                    onValueChange = { customTitle = it },
                    label = "Judul Singkat (opsional)",
                    placeholder = "Misal: Butuh bantuan segera di Blok A2",
                )
                Spacer(Modifier.height(8.dp))
                RukuninTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = "Keterangan Tambahan",
                    placeholder = "Jelaskan kondisi di lapangan",
                    singleLine = false,
                )
                Spacer(Modifier.height(12.dp))
                RukuninPrimaryButton(
                    text = "Siarkan SOS Darurat",
                    onClick = { confirmDialogOpen = true },
                    isLoading = isSubmitting,
                    containerColor = RukuninColors.BrandEmergencyRed,
                )
            }

            Text(
                text = "Riwayat & Kejadian SOS (${alerts.size})",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                color = RukuninColors.CharcoalText,
            )

            if (alerts.isEmpty()) {
                RukuninCard {
                    Text(
                        text = "Tidak ada peringatan SOS aktif saat ini. Lingkungan terpantau aman.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = RukuninColors.MutedSlate,
                    )
                }
            } else {
                alerts.forEach { alert ->
                    SosAlertCard(
                        alert = alert,
                        isSubmitting = isSubmitting,
                        onAck = { onRespondSos(alert.id, "en_route") },
                        onResolve = { onResolveSos(alert.id) },
                    )
                }
            }
        }
    }

    if (confirmDialogOpen) {
        AlertDialog(
            onDismissRequest = { confirmDialogOpen = false },
            icon = {
                Icon(
                    imageVector = Icons.Rounded.WarningAmber,
                    contentDescription = null,
                    tint = RukuninColors.EmergencyRed,
                )
            },
            title = { Text("Konfirmasi Kirim SOS?") },
            text = {
                Text(
                    "Sinyal darurat (${selectedType.labelId}) akan langsung disiarkan ke anggota grup $groupName.",
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        confirmDialogOpen = false
                        onTriggerSos(
                            selectedType,
                            customTitle.ifBlank { "Darurat ${selectedType.labelId}" },
                            note.ifBlank { null },
                        )
                        customTitle = ""
                        note = ""
                    },
                ) {
                    Text("Kirim SOS", color = RukuninColors.EmergencyRed, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { confirmDialogOpen = false }) {
                    Text("Batal")
                }
            },
        )
    }
}

@Composable
private fun SosAlertCard(
    alert: SosAlert,
    isSubmitting: Boolean,
    onAck: () -> Unit,
    onResolve: () -> Unit,
) {
    val isActive = alert.status == "triggered" || alert.status == "acknowledged"
    RukuninCard(
        containerColor = if (isActive) RukuninColors.EmergencyTint else RukuninColors.PureWhite,
        borderColor = if (isActive) RukuninColors.EmergencyRed.copy(alpha = 0.45f) else RukuninColors.HairlineBorder,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "${alert.emergencyType.labelId.uppercase()} • ${alert.status.uppercase()}",
                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                color = if (isActive) RukuninColors.EmergencyRed else RukuninColors.MutedSlate,
            )
            if (alert.originMode == "queued_local") {
                Text(
                    text = "ANTRE LOKAL",
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.WarningAmber,
                )
            }
        }
        Spacer(Modifier.height(4.dp))
        Text(
            text = alert.title,
            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
            color = RukuninColors.CharcoalText,
        )
        Text(
            text = "Pelapor: ${alert.senderName}",
            style = MaterialTheme.typography.bodySmall,
            color = RukuninColors.MutedSlate,
        )
        if (!alert.description.isNullOrBlank()) {
            Spacer(Modifier.height(4.dp))
            Text(
                text = alert.description!!,
                style = MaterialTheme.typography.bodyMedium,
                color = RukuninColors.CharcoalText,
            )
        }
        Spacer(Modifier.height(6.dp))
        val locText = if (alert.latitude != null && alert.longitude != null) {
            String.format(
                Locale.US,
                "Lokasi (%s): %.5f, %.5f (±%dm)",
                alert.locationFreshness,
                alert.latitude,
                alert.longitude,
                alert.accuracyMeters ?: 0,
            )
        } else {
            "Koordinat GPS tidak tersedia (${alert.locationFreshness})"
        }
        Text(text = locText, style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)

        if (alert.responses.isNotEmpty()) {
            Spacer(Modifier.height(6.dp))
            alert.responses.forEach { resp ->
                Text(
                    text = "• ${resp.responderName}: ${resp.responseType} ${resp.etaMinutes?.let { "(ETA ${it}m)" } ?: ""}",
                    style = MaterialTheme.typography.labelSmall,
                    color = RukuninColors.ForestGreen,
                )
            }
        }

        if (isActive && alert.originMode != "queued_local") {
            Spacer(Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                RukuninSecondaryButton(
                    text = "Saya Menuju",
                    onClick = onAck,
                    enabled = !isSubmitting,
                    modifier = Modifier.weight(1f),
                )
                RukuninPrimaryButton(
                    text = "Selesai",
                    onClick = onResolve,
                    enabled = !isSubmitting,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

@Composable
internal fun SiagaLocationView(
    groupName: String,
    locations: List<MemberLocation>,
    activeShareId: String?,
    hasLocationPermission: Boolean,
    isSubmitting: Boolean,
    error: String?,
    feedback: String?,
    onRequestLocationPermission: () -> Unit,
    onStartShare: (Int) -> Unit,
    onStopShare: () -> Unit,
    onBackClick: () -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize()) {
        RukuninSubScreenTopBar(title = "Berbagi Lokasi • $groupName", onBackClick = onBackClick)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            if (!error.isNullOrBlank()) BannerNotice(text = error, isError = true)
            if (!feedback.isNullOrBlank()) BannerNotice(text = feedback, isError = false)

            RukuninCard {
                Text(
                    text = if (activeShareId != null) "Berbagi Lokasi Sedang Aktif" else "Bagikan Lokasi ke Grup",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.CharcoalText,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Lokasi hanya terlihat oleh anggota grup ini dan dapat dihentikan kapan saja.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RukuninColors.MutedSlate,
                )
                Spacer(Modifier.height(12.dp))
                when {
                    !hasLocationPermission -> {
                        RukuninPrimaryButton(
                            text = "Izinkan Akses Lokasi GPS",
                            onClick = onRequestLocationPermission,
                        )
                    }
                    activeShareId != null -> {
                        OutlinedButton(
                            onClick = onStopShare,
                            enabled = !isSubmitting,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 50.dp),
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, RukuninColors.EmergencyRed),
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = RukuninColors.EmergencyRed),
                        ) {
                            Icon(Icons.Rounded.LocationOff, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("Hentikan Berbagi Lokasi", fontWeight = FontWeight.Bold)
                        }
                    }
                    else -> {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            RukuninSecondaryButton(
                                text = "Bagikan 30 Menit",
                                onClick = { onStartShare(30) },
                                enabled = !isSubmitting,
                                modifier = Modifier.weight(1f),
                            )
                            RukuninPrimaryButton(
                                text = "Bagikan 60 Menit",
                                onClick = { onStartShare(60) },
                                isLoading = isSubmitting,
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }
            }

            Text(
                text = "Warga yang Berbagi Lokasi (${locations.size})",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            )

            if (locations.isEmpty()) {
                RukuninCard {
                    Text(
                        text = "Belum ada anggota yang membagikan lokasi aktif saat ini.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = RukuninColors.MutedSlate,
                    )
                }
            } else {
                locations.forEach { loc ->
                    RukuninCard {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.LocationOn, contentDescription = null, tint = RukuninColors.ForestGreen)
                            Spacer(Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = loc.fullName,
                                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                                )
                                Text(
                                    text = String.format(
                                        Locale.US,
                                        "%.5f, %.5f • ±%dm • %s",
                                        loc.latitude,
                                        loc.longitude,
                                        loc.accuracyMeters ?: 0,
                                        loc.freshnessState,
                                    ),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = RukuninColors.MutedSlate,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun SiagaStatusView(
    myStatus: SafetyStatusType,
    memberStatuses: List<MemberSafetyStatus>,
    isSubmitting: Boolean,
    feedback: String?,
    error: String?,
    onUpdateStatus: (SafetyStatusType, String?) -> Unit,
    onBackClick: () -> Unit,
) {
    var note by remember { mutableStateOf("") }

    Column(modifier = Modifier.fillMaxSize()) {
        RukuninSubScreenTopBar(title = "Status Keselamatan", onBackClick = onBackClick)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            if (!error.isNullOrBlank()) BannerNotice(text = error, isError = true)
            if (!feedback.isNullOrBlank()) BannerNotice(text = feedback, isError = false)

            RukuninCard {
                Text(
                    text = "Status Saya Saat Ini: ${myStatus.labelId}",
                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                )
                Spacer(Modifier.height(8.dp))
                RukuninTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = "Catatan Singkat (opsional)",
                    placeholder = "Misal: Keluarga lengkap di rumah",
                )
                Spacer(Modifier.height(10.dp))
                RukuninPrimaryButton(
                    text = "Saya & Keluarga Aman",
                    onClick = { onUpdateStatus(SafetyStatusType.SAFE, note) },
                    enabled = !isSubmitting,
                    containerColor = RukuninColors.BrandSecondaryGreen,
                )
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    RukuninSecondaryButton(
                        text = "Butuh Bantuan",
                        onClick = { onUpdateStatus(SafetyStatusType.NEED_HELP, note) },
                        enabled = !isSubmitting,
                        modifier = Modifier.weight(1f),
                    )
                    RukuninPrimaryButton(
                        text = "Terluka / Medis",
                        onClick = { onUpdateStatus(SafetyStatusType.INJURED, note) },
                        enabled = !isSubmitting,
                        containerColor = RukuninColors.BrandEmergencyRed,
                        modifier = Modifier.weight(1f),
                    )
                }
            }

            Text(
                text = "Status Warga Lingkungan (${memberStatuses.size})",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            )
            memberStatuses.forEach { member ->
                val color = when (member.status) {
                    SafetyStatusType.SAFE -> RukuninColors.SecondaryGreen
                    SafetyStatusType.NEED_HELP -> RukuninColors.WarningAmber
                    SafetyStatusType.INJURED -> RukuninColors.EmergencyRed
                    else -> RukuninColors.MutedSlate
                }
                RukuninCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(member.fullName, style = MaterialTheme.typography.titleMedium)
                            if (!member.statusNote.isNullOrBlank()) {
                                Text(member.statusNote!!, style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                            }
                        }
                        Surface(shape = RoundedCornerShape(999.dp), color = color.copy(alpha = 0.12f)) {
                            Text(
                                text = member.status.labelId + if (member.isStale) " (Lama)" else "",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                color = color,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun SiagaMembersView(
    groupName: String,
    members: List<SiagaGroupMember>,
    onBackClick: () -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize()) {
        RukuninSubScreenTopBar(title = "Anggota • $groupName", onBackClick = onBackClick)

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp),
            contentPadding = PaddingValues(vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            if (members.isEmpty()) {
                item {
                    RukuninCard {
                        Text(
                            text = "Daftar anggota grup belum tersedia.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = RukuninColors.MutedSlate,
                        )
                    }
                }
            }
            items(members, key = { it.id }) { m ->
                RukuninCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                            Box(
                                modifier = Modifier
                                    .size(38.dp)
                                    .background(RukuninColors.PrimaryTint, CircleShape),
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(
                                    text = (m.fullName.firstOrNull() ?: 'W').toString(),
                                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                    color = RukuninColors.ForestGreen,
                                )
                            }
                            Spacer(Modifier.width(12.dp))
                            Column {
                                Text(m.fullName, style = MaterialTheme.typography.titleMedium)
                                Text(
                                    text = "Peran grup: ${m.groupRole}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = RukuninColors.MutedSlate,
                                )
                            }
                        }
                        if (m.canPtt && !m.isMutedByAdmin) {
                            Icon(Icons.Rounded.CheckCircle, contentDescription = "Aktif PTT", tint = RukuninColors.SecondaryGreen)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun BannerNotice(text: String, isError: Boolean) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp),
        shape = RoundedCornerShape(10.dp),
        color = if (isError) RukuninColors.EmergencyTint else RukuninColors.PrimaryTint,
        border = BorderStroke(
            1.dp,
            (if (isError) RukuninColors.EmergencyRed else RukuninColors.SecondaryGreen).copy(alpha = 0.35f),
        ),
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.bodySmall,
            color = if (isError) RukuninColors.EmergencyRedDark else RukuninColors.ForestGreen,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
        )
    }
}
