package id.rukunin.android.feature.profile

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Color as AndroidColor
import android.graphics.Paint
import android.graphics.Path as AndroidPath
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CleaningServices
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Draw
import androidx.compose.material.icons.rounded.HowToVote
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.ReportProblem
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.designsystem.components.DataUrlImage
import id.rukunin.android.core.designsystem.components.ImageDataUrlCodec
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninListSkeleton
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.InventoryAsset
import id.rukunin.android.domain.model.LetterRequest
import id.rukunin.android.domain.model.ResidentReport
import id.rukunin.android.domain.model.UserRole
import java.io.ByteArrayOutputStream
import java.time.LocalDate

@Composable
private fun StatusBannerPair(error: String?, success: String?) {
    error?.let {
        RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
            Text(it, color = RukuninColors.EmergencyRedDark, style = MaterialTheme.typography.bodySmall)
        }
    }
    success?.let {
        RukuninCard(borderColor = RukuninColors.SecondaryGreen, containerColor = RukuninColors.PrimaryTint) {
            Text(it, color = RukuninColors.ForestGreen, style = MaterialTheme.typography.bodySmall)
        }
    }
}

// =========================================================================
// 1. SURAT PENGANTAR DIGITAL
// =========================================================================
private val LETTER_TYPES = listOf(
    "domisili" to "Keterangan Domisili",
    "ktp_kk" to "Pengantar KTP / KK",
    "sktm" to "Keterangan Tidak Mampu",
    "sku" to "Keterangan Usaha (SKU)",
    "pindah" to "Pengantar Pindah",
    "pengantar_umum" to "Surat Pengantar Umum",
)

@Composable
fun LettersScreenContent(
    session: AuthSession,
    viewModel: CommunityServicesViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val role = session.activeMembership?.role ?: UserRole.RESIDENT
    val canReview = role == UserRole.RT_CHAIR || role == UserRole.STAFF
    var showCreate by remember { mutableStateOf(false) }
    var rejectTarget by remember { mutableStateOf<LetterRequest?>(null) }

    LaunchedEffect(session.activeMembership?.tenantId) {
        viewModel.clearMessages()
        viewModel.loadLetters()
    }

    if (showCreate) {
        var letterType by remember { mutableStateOf("domisili") }
        var applicantName by remember { mutableStateOf(session.user.fullName) }
        var applicantNik by remember { mutableStateOf("") }
        var houseCode by remember { mutableStateOf(session.linkedResident?.houseCode.orEmpty()) }
        var purpose by remember { mutableStateOf("") }
        var notes by remember { mutableStateOf("") }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            StatusBannerPair(state.errorMessage, state.successMessage)
            RukuninCard {
                Text("Ajukan Surat Pengantar RT", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                Text("Pilih Jenis Surat:", style = MaterialTheme.typography.labelLarge)
                Spacer(Modifier.height(6.dp))
                LETTER_TYPES.chunked(2).forEach { pair ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        pair.forEach { (code, label) ->
                            FilterChip(
                                selected = letterType == code,
                                onClick = { letterType = code },
                                label = { Text(label, maxLines = 1) },
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = applicantName, onValueChange = { applicantName = it }, label = "Nama Pemohon", placeholder = "Contoh: Budi Santoso", required = true)
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = applicantNik, onValueChange = { applicantNik = it }, label = "NIK (Opsional, 16 digit)", placeholder = "Contoh: 1471012304850001")
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = houseCode, onValueChange = { houseCode = it }, label = "Blok / No. Rumah", placeholder = "Contoh: Blok A-05")
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = purpose, onValueChange = { purpose = it }, label = "Keperluan Surat", placeholder = "Contoh: Pengurusan KTP elektronik & pendaftaran sekolah", required = true, singleLine = false)
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = notes, onValueChange = { notes = it }, label = "Catatan Tambahan (Opsional)", placeholder = "Contoh: Dibutuhkan sebelum Jumat pagi", singleLine = false)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RukuninSecondaryButton(text = "Batal", modifier = Modifier.weight(1f), onClick = { showCreate = false })
                RukuninPrimaryButton(
                    text = "Kirim Pengajuan",
                    leadingIcon = Icons.AutoMirrored.Rounded.Send,
                    modifier = Modifier.weight(1f),
                    isLoading = state.isBusy,
                    enabled = applicantName.isNotBlank() && purpose.trim().length >= 4,
                    onClick = {
                        viewModel.createLetter(letterType, applicantName, applicantNik, houseCode, purpose, notes) {
                            showCreate = false
                        }
                    },
                )
            }
        }
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StatusBannerPair(state.errorMessage, state.successMessage)
        RukuninPrimaryButton(
            text = "Ajukan Surat Pengantar Baru",
            leadingIcon = Icons.Rounded.Add,
            onClick = { showCreate = true },
        )

        if (state.isLoading) {
            RukuninListSkeleton(cardCount = 3)
        } else if (state.letters.isEmpty()) {
            RukuninCard {
                Text(
                    "Belum ada pengajuan surat pengantar. Privasi terjaga: surat hanya terlihat oleh pemohon dan pengurus RT.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RukuninColors.MutedSlate,
                )
            }
        } else {
            state.letters.forEach { item ->
                val isApproved = item.status == "approved"
                val isRejected = item.status == "rejected"
                RukuninCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(item.letterTypeLabel, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        RukuninStatusChip(
                            label = when (item.status) {
                                "approved" -> "Disetujui"
                                "rejected" -> "Ditolak"
                                else -> "Menunggu"
                            },
                            icon = Icons.Rounded.Description,
                            containerColor = when {
                                isApproved -> RukuninColors.PrimaryTint
                                isRejected -> RukuninColors.EmergencyTint
                                else -> RukuninColors.WarningTint
                            },
                            contentColor = when {
                                isApproved -> RukuninColors.ForestGreen
                                isRejected -> RukuninColors.EmergencyRedDark
                                else -> RukuninColors.WarningAmber
                            },
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "${item.applicantName}${item.houseCode?.let { " • Rumah $it" }.orEmpty()}",
                        style = MaterialTheme.typography.labelLarge,
                    )
                    Text("Keperluan: ${item.purpose}", style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                    item.letterNumber?.let { num ->
                        Spacer(Modifier.height(6.dp))
                        Text("No. Surat: $num", style = MaterialTheme.typography.labelMedium, color = RukuninColors.ForestGreen)
                    }
                    item.verifyCode?.let { code ->
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text("Kode Verifikasi: $code", style = MaterialTheme.typography.labelSmall, color = RukuninColors.SecondaryGreen)
                            TextButton(onClick = {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                cm.setPrimaryClip(ClipData.newPlainText("Kode Surat", "https://ruangrt.walworks.my.id/verifikasi-surat/$code"))
                            }) {
                                Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(14.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Salin Link")
                            }
                        }
                    }
                    item.rejectionReason?.let { reason ->
                        Text("Alasan ditolak: $reason", style = MaterialTheme.typography.labelSmall, color = RukuninColors.EmergencyRed)
                    }
                    if (canReview && item.status == "pending") {
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            RukuninPrimaryButton(
                                text = "Setujui & Terbitkan",
                                modifier = Modifier.weight(1f),
                                isLoading = state.isBusy,
                                onClick = { viewModel.reviewLetter(item.id, approve = true) },
                            )
                            OutlinedButton(
                                onClick = { rejectTarget = item },
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("Tolak", color = RukuninColors.EmergencyRed)
                            }
                        }
                    }
                }
            }
        }
    }

    rejectTarget?.let { target ->
        var reason by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { rejectTarget = null },
            title = { Text("Tolak Pengajuan Surat") },
            text = {
                RukuninTextField(value = reason, onValueChange = { reason = it }, label = "Alasan Penolakan")
            },
            confirmButton = {
                TextButton(onClick = {
                    viewModel.reviewLetter(target.id, approve = false, reason = reason)
                    rejectTarget = null
                }) { Text("Tolak", color = RukuninColors.EmergencyRed) }
            },
            dismissButton = { TextButton(onClick = { rejectTarget = null }) { Text("Batal") } },
        )
    }
}

// =========================================================================
// 2. PENGADUAN / LAPORAN WARGA
// =========================================================================
private val REPORT_CATEGORIES = listOf(
    "infrastruktur" to "Infrastruktur",
    "kebersihan" to "Kebersihan",
    "keamanan" to "Keamanan",
    "penerangan" to "Lampu Jalan",
    "drainase" to "Drainase / Air",
    "lainnya" to "Lainnya",
)

@Composable
fun ResidentReportsScreenContent(
    session: AuthSession,
    viewModel: CommunityServicesViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val isManagement = session.activeMembership?.role?.isManagement == true
    var showCreate by remember { mutableStateOf(false) }
    var handleTarget by remember { mutableStateOf<ResidentReport?>(null) }
    var attachedPhoto by remember { mutableStateOf<String?>(null) }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            attachedPhoto = ImageDataUrlCodec.encodeUriToDataUrl(context, uri)
        }
    }

    LaunchedEffect(session.activeMembership?.tenantId) {
        viewModel.clearMessages()
        viewModel.loadReports()
    }

    if (showCreate) {
        var category by remember { mutableStateOf("infrastruktur") }
        var title by remember { mutableStateOf("") }
        var description by remember { mutableStateOf("") }
        var locationNote by remember { mutableStateOf("") }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            StatusBannerPair(state.errorMessage, state.successMessage)
            RukuninCard {
                Text("Kirim Pengaduan / Laporan Warga", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                REPORT_CATEGORIES.chunked(3).forEach { row ->
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        row.forEach { (code, label) ->
                            FilterChip(
                                selected = category == code,
                                onClick = { category = code },
                                label = { Text(label, maxLines = 1) },
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = title, onValueChange = { title = it }, label = "Judul Laporan", placeholder = "Contoh: Lampu jalan Gang Melati mati", required = true)
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = description, onValueChange = { description = it }, label = "Uraian Keluhan / Kejadian", placeholder = "Contoh: Sudah 2 malam padam, kondisi gelap saat warga melintas", required = true, singleLine = false)
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = locationNote, onValueChange = { locationNote = it }, label = "Lokasi Kejadian", placeholder = "Contoh: Gang Melati dekat Pos Kamling")
                Spacer(Modifier.height(10.dp))
                RukuninSecondaryButton(
                    text = if (attachedPhoto == null) "Unggah Foto Kondisi (Opsional)" else "Ganti Foto Kondisi (Terlampir)",
                    leadingIcon = Icons.Rounded.CloudUpload,
                    onClick = { photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                )
                if (attachedPhoto != null) {
                    Spacer(Modifier.height(8.dp))
                    DataUrlImage(dataUrl = attachedPhoto, contentDescription = "Foto laporan", height = 140.dp)
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RukuninSecondaryButton(text = "Batal", modifier = Modifier.weight(1f), onClick = { showCreate = false })
                RukuninPrimaryButton(
                    text = "Kirim Laporan",
                    leadingIcon = Icons.AutoMirrored.Rounded.Send,
                    modifier = Modifier.weight(1f),
                    isLoading = state.isBusy,
                    enabled = title.trim().length >= 3 && description.trim().length >= 5,
                    onClick = {
                        viewModel.createReport(category, title, description, locationNote, attachedPhoto) {
                            attachedPhoto = null
                            showCreate = false
                        }
                    },
                )
            }
        }
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StatusBannerPair(state.errorMessage, state.successMessage)
        RukuninPrimaryButton(text = "Buat Laporan / Pengaduan Baru", leadingIcon = Icons.Rounded.Add, onClick = { showCreate = true })

        if (state.isLoading) {
            RukuninListSkeleton(cardCount = 3)
        } else if (state.reports.isEmpty()) {
            RukuninCard {
                Text("Belum ada laporan warga masuk.", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
            }
        } else {
            state.reports.forEach { r ->
                RukuninCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(r.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        RukuninStatusChip(
                            label = when (r.status) {
                                "resolved" -> "Selesai"
                                "in_progress" -> "Diproses"
                                "rejected" -> "Ditutup"
                                else -> "Menunggu"
                            },
                            icon = Icons.Rounded.ReportProblem,
                            containerColor = when (r.status) {
                                "resolved" -> RukuninColors.PrimaryTint
                                "in_progress" -> RukuninColors.InfoTint
                                else -> RukuninColors.WarningTint
                            },
                            contentColor = when (r.status) {
                                "resolved" -> RukuninColors.ForestGreen
                                "in_progress" -> RukuninColors.InfoBlue
                                else -> RukuninColors.WarningAmber
                            },
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Text("${r.reporterName} • ${r.category.uppercase()}", style = MaterialTheme.typography.labelSmall, color = RukuninColors.SecondaryGreen)
                    Spacer(Modifier.height(4.dp))
                    Text(r.description, style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                    r.locationNote?.let {
                        Text("Lokasi: $it", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                    }
                    if (!r.photoUrl.isNullOrBlank()) {
                        Spacer(Modifier.height(8.dp))
                        DataUrlImage(dataUrl = r.photoUrl, contentDescription = "Foto pengaduan", height = 150.dp)
                    }
                    r.responseNote?.let { note ->
                        Spacer(Modifier.height(6.dp))
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = RukuninColors.PrimaryTint,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(
                                "Tanggapan Pengurus: $note",
                                style = MaterialTheme.typography.bodySmall,
                                color = RukuninColors.ForestGreen,
                                modifier = Modifier.padding(10.dp),
                            )
                        }
                    }
                    if (isManagement) {
                        Spacer(Modifier.height(8.dp))
                        RukuninSecondaryButton(text = "Tindak Lanjuti / Ubah Status", onClick = { handleTarget = r })
                    }
                }
            }
        }
    }

    handleTarget?.let { rep ->
        var nextStatus by remember(rep) { mutableStateOf(if (rep.status == "submitted") "in_progress" else "resolved") }
        var note by remember(rep) { mutableStateOf(rep.responseNote.orEmpty()) }
        AlertDialog(
            onDismissRequest = { handleTarget = null },
            title = { Text("Tindak Lanjut Laporan") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        listOf("in_progress" to "Diproses", "resolved" to "Selesai", "rejected" to "Tutup").forEach { (st, lbl) ->
                            FilterChip(selected = nextStatus == st, onClick = { nextStatus = st }, label = { Text(lbl) })
                        }
                    }
                    RukuninTextField(value = note, onValueChange = { note = it }, label = "Catatan Tanggapan Pengurus", singleLine = false)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    viewModel.updateReport(rep.id, nextStatus, note)
                    handleTarget = null
                }) { Text("Simpan") }
            },
            dismissButton = { TextButton(onClick = { handleTarget = null }) { Text("Batal") } },
        )
    }
}

// =========================================================================
// 3. BUKU TAMU 1x24 JAM
// =========================================================================
@Composable
fun GuestBookScreenContent(
    session: AuthSession,
    viewModel: CommunityServicesViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var showCreate by remember { mutableStateOf(false) }

    LaunchedEffect(session.activeMembership?.tenantId) {
        viewModel.clearMessages()
        viewModel.loadGuests()
    }

    if (showCreate) {
        var guestName by remember { mutableStateOf("") }
        var guestPhone by remember { mutableStateOf("") }
        var guestCount by remember { mutableStateOf("1") }
        var visitType by remember { mutableStateOf("menginap") }
        var purpose by remember { mutableStateOf("") }
        var plate by remember { mutableStateOf("") }
        var houseCode by remember { mutableStateOf(session.linkedResident?.houseCode.orEmpty()) }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            StatusBannerPair(state.errorMessage, state.successMessage)
            RukuninCard {
                Text("Lapor Tamu 1×24 Jam", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("menginap" to "Menginap", "berkunjung" to "Berkunjung", "pekerja" to "Pekerja/Tukang").forEach { (k, l) ->
                        FilterChip(selected = visitType == k, onClick = { visitType = k }, label = { Text(l) })
                    }
                }
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = guestName, onValueChange = { guestName = it }, label = "Nama Tamu", placeholder = "Contoh: Andi Wijaya", required = true)
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = houseCode, onValueChange = { houseCode = it }, label = "Rumah Tujuan (Blok / No)", placeholder = "Contoh: Blok B-12")
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = purpose, onValueChange = { purpose = it }, label = "Keperluan / Hubungan", placeholder = "Contoh: Kerabat menginap 2 malam", required = true, singleLine = false)
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    RukuninTextField(value = guestCount, onValueChange = { guestCount = it.filter(Char::isDigit) }, label = "Jumlah Orang", placeholder = "1", modifier = Modifier.weight(1f))
                    RukuninTextField(value = plate, onValueChange = { plate = it }, label = "Plat Kendaraan", placeholder = "BM 1234 AB", modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = guestPhone, onValueChange = { guestPhone = it }, label = "No. HP Tamu (Opsional)", placeholder = "0812xxxxxxxx")
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RukuninSecondaryButton(text = "Batal", modifier = Modifier.weight(1f), onClick = { showCreate = false })
                RukuninPrimaryButton(
                    text = "Simpan Laporan Tamu",
                    leadingIcon = Icons.Rounded.Save,
                    modifier = Modifier.weight(1f),
                    isLoading = state.isBusy,
                    enabled = guestName.trim().length >= 2 && purpose.trim().length >= 3,
                    onClick = {
                        viewModel.createGuest(
                            guestName = guestName,
                            guestIdNumber = null,
                            guestPhone = guestPhone,
                            guestCount = guestCount.toIntOrNull() ?: 1,
                            visitType = visitType,
                            purpose = purpose,
                            vehiclePlate = plate,
                            houseCode = houseCode,
                        ) { showCreate = false }
                    },
                )
            }
        }
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StatusBannerPair(state.errorMessage, state.successMessage)
        RukuninPrimaryButton(text = "Catat Tamu Menginap / Berkunjung", leadingIcon = Icons.Rounded.PersonAdd, onClick = { showCreate = true })

        if (state.isLoading) {
            RukuninListSkeleton(cardCount = 3)
        } else if (state.guests.isEmpty()) {
            RukuninCard {
                Text("Belum ada catatan tamu 1×24 jam.", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
            }
        } else {
            state.guests.forEach { g ->
                val isActive = g.status == "active"
                RukuninCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("${g.guestName} (${g.guestCount} org)", style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        RukuninStatusChip(
                            label = if (isActive) "Sedang Bertamu" else "Sudah Pulang",
                            icon = Icons.Rounded.PersonAdd,
                            containerColor = if (isActive) RukuninColors.PrimaryTint else RukuninColors.OffWhiteBg,
                            contentColor = if (isActive) RukuninColors.ForestGreen else RukuninColors.MutedSlate,
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Rumah ${g.houseCode ?: "-"} • ${g.visitType.uppercase()}${g.vehiclePlate?.let { " • $it" }.orEmpty()}",
                        style = MaterialTheme.typography.labelSmall,
                        color = RukuninColors.SecondaryGreen,
                    )
                    Text("Keperluan: ${g.purpose}", style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                    if (isActive) {
                        Spacer(Modifier.height(8.dp))
                        RukuninSecondaryButton(
                            text = "Tandai Tamu Sudah Pulang (Check-Out)",
                            onClick = { viewModel.checkoutGuest(g.id) },
                        )
                    }
                }
            }
        }
    }
}

// =========================================================================
// 4. MUSYAWARAH & VOTING (1 RUMAH = 1 SUARA, BISA PINDAH PILIHAN)
// =========================================================================
@Composable
fun PollsScreenContent(
    session: AuthSession,
    viewModel: CommunityServicesViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val role = session.activeMembership?.role ?: UserRole.RESIDENT
    val canCreate = role == UserRole.RT_CHAIR || role == UserRole.STAFF
    var showCreate by remember { mutableStateOf(false) }

    LaunchedEffect(session.activeMembership?.tenantId) {
        viewModel.clearMessages()
        viewModel.loadPolls()
    }

    if (showCreate) {
        var title by remember { mutableStateOf("") }
        var desc by remember { mutableStateOf("") }
        var opt1 by remember { mutableStateOf("Setuju") }
        var opt2 by remember { mutableStateOf("Tidak Setuju") }
        var opt3 by remember { mutableStateOf("") }

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            StatusBannerPair(state.errorMessage, state.successMessage)
            RukuninCard {
                Text("Buat Musyawarah / Voting RT", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                RukuninTextField(value = title, onValueChange = { title = it }, label = "Topik Voting", placeholder = "Contoh: Jadwal Kerja Bakti Minggu Depan", required = true)
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = desc, onValueChange = { desc = it }, label = "Penjelasan Singkat", placeholder = "Contoh: Pilih hari paling cocok untuk gotong royong RT", singleLine = false)
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = opt1, onValueChange = { opt1 = it }, label = "Pilihan 1", placeholder = "Contoh: Setuju", required = true)
                Spacer(Modifier.height(6.dp))
                RukuninTextField(value = opt2, onValueChange = { opt2 = it }, label = "Pilihan 2", placeholder = "Contoh: Tidak Setuju", required = true)
                Spacer(Modifier.height(6.dp))
                RukuninTextField(value = opt3, onValueChange = { opt3 = it }, label = "Pilihan 3 (Opsional)", placeholder = "Contoh: Jadwal Ulang")
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RukuninSecondaryButton(text = "Batal", modifier = Modifier.weight(1f), onClick = { showCreate = false })
                RukuninPrimaryButton(
                    text = "Buka Voting",
                    leadingIcon = Icons.Rounded.HowToVote,
                    modifier = Modifier.weight(1f),
                    isLoading = state.isBusy,
                    enabled = title.trim().length >= 4 && listOf(opt1, opt2, opt3).count { it.isNotBlank() } >= 2,
                    onClick = {
                        viewModel.createPoll(
                            title = title,
                            description = desc,
                            options = listOf(opt1, opt2, opt3).map { it.trim() }.filter { it.isNotEmpty() },
                        ) { showCreate = false }
                    },
                )
            }
        }
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StatusBannerPair(state.errorMessage, state.successMessage)
        if (canCreate) {
            RukuninPrimaryButton(text = "Buat Voting / Musyawarah Baru", leadingIcon = Icons.Rounded.Add, onClick = { showCreate = true })
        }

        if (state.isLoading) {
            RukuninListSkeleton(cardCount = 3)
        } else if (state.polls.isEmpty()) {
            RukuninCard {
                Text("Belum ada sesi musyawarah atau voting aktif di RT ini.", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
            }
        } else {
            state.polls.forEach { poll ->
                val isOpen = poll.status == "open"
                RukuninCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(poll.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                        RukuninStatusChip(
                            label = if (isOpen) "Dibuka" else "Ditutup",
                            icon = Icons.Rounded.HowToVote,
                            containerColor = if (isOpen) RukuninColors.PrimaryTint else RukuninColors.OffWhiteBg,
                            contentColor = if (isOpen) RukuninColors.ForestGreen else RukuninColors.MutedSlate,
                        )
                    }
                    poll.description?.let {
                        Spacer(Modifier.height(4.dp))
                        Text(it, style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "${poll.totalVotes} suara rumah • 1 Rumah = 1 Suara${if (isOpen) " (ketuk pilihan untuk memilih/mengubah)" else ""}",
                        style = MaterialTheme.typography.labelSmall,
                        color = RukuninColors.SecondaryGreen,
                    )
                    Spacer(Modifier.height(10.dp))
                    poll.options.forEach { opt ->
                        val selected = poll.myOptionId == opt.id
                        Surface(
                            onClick = { if (isOpen && !state.isBusy) viewModel.castVote(poll.id, opt.id) },
                            enabled = isOpen && !state.isBusy,
                            shape = RoundedCornerShape(12.dp),
                            color = if (selected) RukuninColors.PrimaryTint else RukuninColors.OffWhiteBg,
                            border = BorderStroke(
                                width = if (selected) 1.5.dp else 1.dp,
                                color = if (selected) RukuninColors.SecondaryGreen else RukuninColors.HairlineBorder,
                            ),
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                        ) {
                            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                        if (selected) {
                                            Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = RukuninColors.ForestGreen, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                        }
                                        Text(
                                            opt.label,
                                            style = MaterialTheme.typography.labelLarge.copy(
                                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                            ),
                                            color = RukuninColors.CharcoalText,
                                        )
                                    }
                                    Text("${opt.percentage}% (${opt.votes})", style = MaterialTheme.typography.labelSmall, color = RukuninColors.ForestGreen)
                                }
                                LinearProgressIndicator(
                                    progress = { (opt.percentage / 100f).coerceIn(0f, 1f) },
                                    modifier = Modifier.fillMaxWidth().height(6.dp),
                                    color = RukuninColors.SecondaryGreen,
                                    trackColor = RukuninColors.HairlineBorder,
                                )
                            }
                        }
                    }
                    if (canCreate) {
                        Spacer(Modifier.height(8.dp))
                        RukuninSecondaryButton(
                            text = if (isOpen) "Tutup Voting" else "Buka Kembali Voting",
                            onClick = { viewModel.togglePollStatus(poll.id, if (isOpen) "closed" else "open") },
                        )
                    }
                }
            }
        }
    }
}

// =========================================================================
// 5. INVENTARIS & PEMINJAMAN ASET RT
// =========================================================================
@Composable
fun InventoryScreenContent(
    session: AuthSession,
    viewModel: CommunityServicesViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val isManagement = session.activeMembership?.role?.isManagement == true
    var subTab by remember { mutableIntStateOf(0) }
    var showAddAsset by remember { mutableStateOf(false) }
    var borrowTarget by remember { mutableStateOf<InventoryAsset?>(null) }

    LaunchedEffect(session.activeMembership?.tenantId) {
        viewModel.clearMessages()
        viewModel.loadInventory()
    }

    if (showAddAsset) {
        var name by remember { mutableStateOf("") }
        var qty by remember { mutableStateOf("1") }
        var storage by remember { mutableStateOf("Balai RT") }
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            StatusBannerPair(state.errorMessage, state.successMessage)
            RukuninCard {
                Text("Tambah Barang Inventaris RT", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                RukuninTextField(value = name, onValueChange = { name = it }, label = "Nama Barang", placeholder = "Contoh: Tenda Hajatan 4x6m", required = true)
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = qty, onValueChange = { qty = it.filter(Char::isDigit) }, label = "Jumlah Unit", placeholder = "Contoh: 2", required = true)
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = storage, onValueChange = { storage = it }, label = "Lokasi Penyimpanan", placeholder = "Contoh: Gudang Balai RT")
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RukuninSecondaryButton(text = "Batal", modifier = Modifier.weight(1f), onClick = { showAddAsset = false })
                RukuninPrimaryButton(
                    text = "Simpan Aset",
                    leadingIcon = Icons.Rounded.Save,
                    modifier = Modifier.weight(1f),
                    isLoading = state.isBusy,
                    enabled = name.trim().length >= 2,
                    onClick = {
                        viewModel.createAsset(name, "umum", qty.toIntOrNull() ?: 1, "baik", storage, null) {
                            showAddAsset = false
                        }
                    },
                )
            }
        }
        return
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StatusBannerPair(state.errorMessage, state.successMessage)
        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
            SegmentedButton(selected = subTab == 0, onClick = { subTab = 0 }, shape = SegmentedButtonDefaults.itemShape(0, 2)) {
                Text("Daftar Aset (${state.assets.size})")
            }
            SegmentedButton(selected = subTab == 1, onClick = { subTab = 1 }, shape = SegmentedButtonDefaults.itemShape(1, 2)) {
                Text("Peminjaman (${state.loans.size})")
            }
        }

        if (isManagement && subTab == 0) {
            RukuninPrimaryButton(text = "Tambah Barang Inventaris RT", leadingIcon = Icons.Rounded.Add, onClick = { showAddAsset = true })
        }

        if (state.isLoading) {
            RukuninListSkeleton(cardCount = 3)
        } else if (subTab == 0) {
            if (state.assets.isEmpty()) {
                RukuninCard { Text("Belum ada barang inventaris tercatat.", color = RukuninColors.MutedSlate) }
            } else {
                state.assets.forEach { asset ->
                    RukuninCard {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(asset.name, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                            RukuninStatusChip(
                                label = "Tersedia ${asset.availableQty}/${asset.totalQty}",
                                icon = Icons.Rounded.Inventory2,
                                containerColor = if (asset.availableQty > 0) RukuninColors.PrimaryTint else RukuninColors.WarningTint,
                                contentColor = if (asset.availableQty > 0) RukuninColors.ForestGreen else RukuninColors.WarningAmber,
                            )
                        }
                        Text(
                            "Kondisi: ${asset.condition} • Lokasi: ${asset.storageLocation ?: "-"}",
                            style = MaterialTheme.typography.labelSmall,
                            color = RukuninColors.MutedSlate,
                        )
                        if (asset.availableQty > 0) {
                            Spacer(Modifier.height(8.dp))
                            RukuninSecondaryButton(text = "Ajukan Peminjaman", onClick = { borrowTarget = asset })
                        }
                    }
                }
            }
        } else {
            if (state.loans.isEmpty()) {
                RukuninCard { Text("Belum ada riwayat peminjaman aset.", color = RukuninColors.MutedSlate) }
            } else {
                state.loans.forEach { loan ->
                    RukuninCard {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("${loan.assetName} (${loan.qty} unit)", style = MaterialTheme.typography.titleMedium)
                            Text(
                                when (loan.status) {
                                    "borrowed" -> "Dipinjam"
                                    "returned" -> "Dikembalikan"
                                    "rejected" -> "Ditolak"
                                    else -> "Menunggu"
                                },
                                style = MaterialTheme.typography.labelSmall,
                                color = RukuninColors.ForestGreen,
                            )
                        }
                        Text("Peminjam: ${loan.borrowerName}${loan.houseCode?.let { " ($it)" }.orEmpty()}", style = MaterialTheme.typography.bodySmall)
                        Text("Keperluan: ${loan.purpose} • Tanggal: ${loan.neededDate}", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                        if (isManagement && loan.status == "requested") {
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                RukuninPrimaryButton(text = "Setujui", modifier = Modifier.weight(1f), onClick = { viewModel.reviewLoan(loan.id, "approve") })
                                OutlinedButton(onClick = { viewModel.reviewLoan(loan.id, "reject") }, modifier = Modifier.weight(1f)) {
                                    Text("Tolak", color = RukuninColors.EmergencyRed)
                                }
                            }
                        } else if (isManagement && loan.status == "borrowed") {
                            Spacer(Modifier.height(8.dp))
                            RukuninPrimaryButton(text = "Tandai Sudah Dikembalikan", onClick = { viewModel.reviewLoan(loan.id, "return") })
                        }
                    }
                }
            }
        }
    }

    borrowTarget?.let { asset ->
        var qty by remember { mutableStateOf("1") }
        var purpose by remember { mutableStateOf("") }
        var neededDate by remember { mutableStateOf(LocalDate.now().toString()) }
        AlertDialog(
            onDismissRequest = { borrowTarget = null },
            title = { Text("Pinjam ${asset.name}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Tersedia ${asset.availableQty} dari ${asset.totalQty} unit.", style = MaterialTheme.typography.labelSmall, color = RukuninColors.SecondaryGreen)
                    RukuninTextField(value = qty, onValueChange = { qty = it.filter(Char::isDigit) }, label = "Jumlah Unit", placeholder = "1", required = true)
                    RukuninTextField(value = purpose, onValueChange = { purpose = it }, label = "Keperluan Peminjaman", placeholder = "Contoh: Acara syukuran keluarga", required = true)
                    RukuninTextField(value = neededDate, onValueChange = { neededDate = it }, label = "Tanggal Pakai (YYYY-MM-DD)", placeholder = "2026-12-30", required = true)
                }
            },
            confirmButton = {
                TextButton(
                    enabled = purpose.trim().length >= 3,
                    onClick = {
                        viewModel.createLoan(asset.id, qty.toIntOrNull() ?: 1, purpose, neededDate, null, session.linkedResident?.houseCode) {
                            borrowTarget = null
                            subTab = 1
                        }
                    },
                ) { Text("Ajukan") }
            },
            dismissButton = { TextButton(onClick = { borrowTarget = null }) { Text("Batal") } },
        )
    }
}

// =========================================================================
// 6. NOTIFIKASI IN-APP
// =========================================================================
@Composable
fun NotificationsScreenContent(
    session: AuthSession,
    viewModel: CommunityServicesViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(session.activeMembership?.tenantId) {
        viewModel.loadNotifications()
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StatusBannerPair(state.errorMessage, state.successMessage)
        if (state.unreadNotifications > 0) {
            RukuninSecondaryButton(
                text = "Tandai Semua Sudah Dibaca (${state.unreadNotifications})",
                onClick = viewModel::markAllNotificationsRead,
            )
        }
        if (state.isLoading) {
            RukuninListSkeleton(cardCount = 4)
        } else if (state.notifications.isEmpty()) {
            RukuninCard {
                Text("Belum ada notifikasi lingkungan untuk akun Anda.", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
            }
        } else {
            state.notifications.forEach { n ->
                RukuninCard(
                    containerColor = if (n.isRead) RukuninColors.PureWhite else RukuninColors.PrimaryTint,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(
                            Icons.Rounded.NotificationsActive,
                            contentDescription = null,
                            tint = if (n.isRead) RukuninColors.MutedSlate else RukuninColors.ForestGreen,
                            modifier = Modifier.size(18.dp),
                        )
                        Text(n.title, style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(n.body, style = MaterialTheme.typography.bodySmall, color = RukuninColors.MutedSlate)
                    Spacer(Modifier.height(4.dp))
                    Text(n.createdAt.take(16).replace("T", " "), style = MaterialTheme.typography.labelSmall, color = RukuninColors.SecondaryGreen)
                }
            }
        }
    }
}

// =========================================================================
// 7. TANDA TANGAN DIGITAL (CANVAS JARI + UPLOAD GAMBAR — SEMUA ROLE)
// =========================================================================
@Composable
fun DigitalSignatureScreenContent(
    session: AuthSession,
    viewModel: CommunityServicesViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val strokes = remember { mutableStateListOf<List<Offset>>() }
    var currentStroke by remember { mutableStateOf<List<Offset>>(emptyList()) }

    val sigPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            val encoded = ImageDataUrlCodec.encodeUriToDataUrl(context, uri)
            if (encoded != null) viewModel.saveSignature(encoded)
        }
    }

    LaunchedEffect(session.user.id) {
        viewModel.clearMessages()
        viewModel.loadSignature()
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StatusBannerPair(state.errorMessage, state.successMessage)
        RukuninCard {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.Draw, contentDescription = null, tint = RukuninColors.ForestGreen)
                Text("Tanda Tangan Digital Resmi", style = MaterialTheme.typography.titleMedium)
            }
            Spacer(Modifier.height(6.dp))
            Text(
                "Tersedia untuk semua role (${session.activeMembership?.role?.labelId ?: "Pengguna"}). Digunakan otomatis pada surat pengantar & dokumen RT.",
                style = MaterialTheme.typography.bodySmall,
                color = RukuninColors.MutedSlate,
            )
            if (!state.signatureUrl.isNullOrBlank()) {
                Spacer(Modifier.height(10.dp))
                Text("Tanda Tangan Tersimpan:", style = MaterialTheme.typography.labelLarge)
                Spacer(Modifier.height(6.dp))
                DataUrlImage(dataUrl = state.signatureUrl, contentDescription = "Tanda tangan tersimpan", height = 110.dp)
                Spacer(Modifier.height(8.dp))
                OutlinedButton(onClick = viewModel::deleteSignature, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Rounded.Delete, contentDescription = null, tint = RukuninColors.EmergencyRed, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Hapus Tanda Tangan", color = RukuninColors.EmergencyRed)
                }
            }
        }

        RukuninCard {
            Text("Gambar Tanda Tangan Langsung di Bawah", style = MaterialTheme.typography.labelLarge)
            Spacer(Modifier.height(8.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(190.dp)
                    .background(Color.White, RoundedCornerShape(12.dp))
                    .pointerInput(Unit) {
                        detectDragGestures(
                            onDragStart = { offset -> currentStroke = listOf(offset) },
                            onDrag = { change, _ ->
                                change.consume()
                                currentStroke = currentStroke + change.position
                            },
                            onDragEnd = {
                                if (currentStroke.size >= 2) strokes.add(currentStroke)
                                currentStroke = emptyList()
                            },
                        )
                    },
            ) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val all = strokes + listOf(currentStroke)
                    all.forEach { pts ->
                        if (pts.size >= 2) {
                            val path = Path().apply {
                                moveTo(pts.first().x, pts.first().y)
                                for (i in 1 until pts.size) lineTo(pts[i].x, pts[i].y)
                            }
                            drawPath(
                                path = path,
                                color = Color(0xFF0E3B2E),
                                style = Stroke(width = 6f, cap = StrokeCap.Round, join = StrokeJoin.Round),
                            )
                        }
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RukuninSecondaryButton(
                    text = "Bersihkan",
                    leadingIcon = Icons.Rounded.CleaningServices,
                    modifier = Modifier.weight(1f),
                    onClick = {
                        strokes.clear()
                        currentStroke = emptyList()
                    },
                )
                RukuninPrimaryButton(
                    text = "Simpan TTD",
                    leadingIcon = Icons.Rounded.Save,
                    modifier = Modifier.weight(1f),
                    isLoading = state.isBusy,
                    enabled = strokes.isNotEmpty(),
                    onClick = {
                        val pngDataUrl = renderStrokesToPngDataUrl(strokes.toList())
                        if (pngDataUrl != null) viewModel.saveSignature(pngDataUrl)
                    },
                )
            }
            Spacer(Modifier.height(8.dp))
            RukuninSecondaryButton(
                text = "Atau Unggah Foto Tanda Tangan dari Galeri",
                leadingIcon = Icons.Rounded.CloudUpload,
                onClick = { sigPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
            )
        }
    }
}

private fun renderStrokesToPngDataUrl(strokes: List<List<Offset>>): String? {
    if (strokes.isEmpty()) return null
    val allPts = strokes.flatten()
    if (allPts.isEmpty()) return null
    val maxX = maxOf(600f, (allPts.maxOfOrNull { it.x } ?: 600f) + 24f)
    val maxY = maxOf(240f, (allPts.maxOfOrNull { it.y } ?: 240f) + 24f)
    val width = 640
    val height = 240
    val scaleX = width / maxX
    val scaleY = height / maxY

    val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    val canvas = AndroidCanvas(bmp)
    canvas.drawColor(AndroidColor.TRANSPARENT)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = AndroidColor.parseColor("#0E3B2E")
        style = Paint.Style.STROKE
        strokeWidth = 6f
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    strokes.forEach { pts ->
        if (pts.size >= 2) {
            val path = AndroidPath()
            path.moveTo(pts.first().x * scaleX, pts.first().y * scaleY)
            for (i in 1 until pts.size) {
                path.lineTo(pts[i].x * scaleX, pts[i].y * scaleY)
            }
            canvas.drawPath(path, paint)
        }
    }
    val out = ByteArrayOutputStream()
    bmp.compress(Bitmap.CompressFormat.PNG, 95, out)
    val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    return "data:image/png;base64,$b64"
}

// =========================================================================
// 8. LOGO KHUSUS RT (KETUA RT)
// =========================================================================
@Composable
fun RtLogoSettingsScreenContent(
    session: AuthSession,
    onRefreshSession: () -> Unit,
    viewModel: CommunityServicesViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val logoUrl = session.activeMembership?.logoUrl

    val logoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            val encoded = ImageDataUrlCodec.encodeUriToDataUrl(context, uri)
            if (encoded != null) {
                viewModel.updateTenantLogo(encoded, onUpdated = onRefreshSession)
            }
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        StatusBannerPair(state.errorMessage, state.successMessage)
        RukuninCard {
            Text("Logo Khusus ${session.activeMembership?.tenantName ?: "RT"}", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(6.dp))
            Text(
                "Unggah logo khusus lingkungan RT Anda. Logo ini akan tampil di header dashboard, portal warga, dan kop surat pengantar PDF.",
                style = MaterialTheme.typography.bodySmall,
                color = RukuninColors.MutedSlate,
            )
            Spacer(Modifier.height(12.dp))
            if (!logoUrl.isNullOrBlank()) {
                DataUrlImage(dataUrl = logoUrl, contentDescription = "Logo RT aktif", height = 130.dp)
                Spacer(Modifier.height(10.dp))
            }
            RukuninPrimaryButton(
                text = if (logoUrl.isNullOrBlank()) "Unggah Logo RT dari Galeri" else "Ganti Logo RT",
                leadingIcon = Icons.Rounded.CloudUpload,
                isLoading = state.isBusy,
                onClick = { logoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
            )
            if (!logoUrl.isNullOrBlank()) {
                Spacer(Modifier.height(8.dp))
                OutlinedButton(
                    onClick = { viewModel.updateTenantLogo(null, onUpdated = onRefreshSession) },
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text("Hapus Logo RT", color = RukuninColors.EmergencyRed)
                }
            }
        }
    }
}
