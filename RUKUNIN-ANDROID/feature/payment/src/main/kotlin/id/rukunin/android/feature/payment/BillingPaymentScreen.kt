package id.rukunin.android.feature.payment

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Chat
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.PostAdd
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.common.MoneyFormatter
import id.rukunin.android.core.common.QrisDynamicConverter
import id.rukunin.android.core.designsystem.components.DataUrlImage
import id.rukunin.android.core.designsystem.components.FabMenuOption
import id.rukunin.android.core.designsystem.components.ImageDataUrlCodec
import id.rukunin.android.core.designsystem.components.QrisBitmapHelper
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninCircularExpandableFab
import id.rukunin.android.core.designsystem.components.RukuninListSkeleton
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.components.RukuninSubScreenTopBar
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.Invoice
import id.rukunin.android.domain.model.InvoiceStatus
import id.rukunin.android.domain.model.PaymentStatus
import id.rukunin.android.domain.model.UserRole

@Composable
fun BillingPaymentRoute(
    role: UserRole,
    viewModel: BillingPaymentViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var staffTab by remember { mutableIntStateOf(0) }
    var rejectTargetId by remember { mutableStateOf<String?>(null) }
    var showGenerateDialog by remember { mutableStateOf(false) }
    var editInvoiceTarget by remember { mutableStateOf<Invoice?>(null) }
    var cancelInvoiceTarget by remember { mutableStateOf<Invoice?>(null) }
    var deleteInvoiceTarget by remember { mutableStateOf<Invoice?>(null) }
    var showTariffDialog by remember { mutableStateOf(false) }

    val proofPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            val encoded = ImageDataUrlCodec.encodeUriToDataUrl(context, uri)
            if (encoded != null) {
                viewModel.attachProof(encoded, "Bukti Foto Terlampir")
            }
        }
    }

    LaunchedEffect(role) {
        viewModel.load(role)
    }

    val canGenerateInvoices = (role == UserRole.RT_CHAIR || role == UserRole.TREASURER) && state.feeTypes.isNotEmpty()
    val fabOptions = remember(canGenerateInvoices) {
        if (canGenerateInvoices) {
            listOf(
                FabMenuOption(
                    id = "generate_invoice",
                    title = "Terbitkan Tagihan Baru",
                    subtitle = "Buat tagihan iuran periode berikutnya",
                    icon = Icons.Rounded.PostAdd,
                    onClick = { showGenerateDialog = true },
                ),
            )
        } else {
            emptyList()
        }
    }

    if (showGenerateDialog && state.feeTypes.isNotEmpty()) {
        var selectedFee by remember(state.feeTypes) { mutableStateOf(state.feeTypes.first()) }
        var label by remember { mutableStateOf("Desember 2026") }
        var start by remember { mutableStateOf("2026-12-01") }
        var end by remember { mutableStateOf("2026-12-31") }
        var due by remember { mutableStateOf("2026-12-10") }
        Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Terbitkan Tagihan Periode",
                onBackClick = { showGenerateDialog = false },
            )
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                RukuninCard {
                    if (state.feeTypes.size > 1) {
                        Text("Pilih Jenis Iuran:", style = MaterialTheme.typography.labelLarge)
                        state.feeTypes.forEach { fee ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { selectedFee = fee },
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                RadioButton(selected = selectedFee.id == fee.id, onClick = { selectedFee = fee })
                                Text("${fee.name} (${MoneyFormatter.formatIdr(fee.amount)})", style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    } else {
                        Text("${selectedFee.name} • ${MoneyFormatter.formatIdr(selectedFee.amount)}", style = MaterialTheme.typography.labelLarge, color = RukuninColors.ForestGreen)
                    }
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = label, onValueChange = { label = it }, label = "Label Periode", placeholder = "Contoh: Januari 2027", required = true)
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = start, onValueChange = { start = it }, label = "Mulai (YYYY-MM-DD)", placeholder = "2027-01-01", required = true)
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = end, onValueChange = { end = it }, label = "Selesai (YYYY-MM-DD)", placeholder = "2027-01-31", required = true)
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = due, onValueChange = { due = it }, label = "Jatuh Tempo (YYYY-MM-DD)", placeholder = "2027-01-10", required = true)
                }
                RukuninPrimaryButton(
                    text = "Terbitkan Tagihan Sekarang",
                    isLoading = state.isSubmitting,
                    onClick = {
                        viewModel.generateInvoices(selectedFee.id, label, start, end, due, role)
                        showGenerateDialog = false
                    },
                )
            }
        }
        return
    }

    editInvoiceTarget?.let { inv ->
        var amount by remember(inv) { mutableStateOf(inv.amount) }
        var dueDate by remember(inv) { mutableStateOf(inv.dueDate) }
        Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Edit Tagihan — ${inv.houseCode}",
                onBackClick = { editInvoiceTarget = null },
            )
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                RukuninCard {
                    Text("${inv.feeName} • ${inv.periodLabel}", style = MaterialTheme.typography.labelLarge, color = RukuninColors.ForestGreen)
                    Spacer(Modifier.height(10.dp))
                    RukuninTextField(value = amount, onValueChange = { amount = it }, label = "Nominal Tagihan")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = dueDate, onValueChange = { dueDate = it }, label = "Jatuh Tempo (YYYY-MM-DD)")
                }
                RukuninPrimaryButton(
                    text = "Simpan Perubahan",
                    isLoading = state.isSubmitting,
                    onClick = {
                        viewModel.updateInvoice(inv.id, amount, dueDate, role)
                        editInvoiceTarget = null
                    },
                )
            }
        }
        return
    }

    Box(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = if (canGenerateInvoices) 92.dp else 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = if (role == UserRole.RESIDENT) "Tagihan & Pembayaran Iuran" else "Tagihan & Verifikasi Bayar",
                    style = MaterialTheme.typography.headlineSmall,
                    modifier = Modifier.weight(1f),
                )
                if (role == UserRole.RESIDENT && state.feeTypes.isNotEmpty()) {
                    OutlinedButton(onClick = { showTariffDialog = true }) {
                        Icon(Icons.Rounded.Info, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.size(4.dp))
                        Text("Tarif Iuran RT")
                    }
                }
            }

            state.errorMessage?.let {
                RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
                    Text(it, color = RukuninColors.EmergencyRedDark)
                }
            }
            state.successMessage?.let {
                RukuninCard(borderColor = RukuninColors.SecondaryGreen, containerColor = RukuninColors.PrimaryTint) {
                    Text(it, color = RukuninColors.ForestGreen)
                }
            }

            if (state.isLoading) {
                RukuninListSkeleton(cardCount = 4)
            } else if (role == UserRole.RESIDENT) {
                val openInvoices = state.invoices.filter {
                    it.status != InvoiceStatus.PAID && it.status != InvoiceStatus.CANCELLED
                }

                if (state.feeTypes.isNotEmpty()) {
                    val monthlyTotalSen = state.feeTypes.sumOf { MoneyFormatter.toSen(it.amount) }
                    RukuninCard(containerColor = RukuninColors.PrimaryTint, borderColor = RukuninColors.SecondaryGreen) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                "Ketentuan Tarif Iuran Resmi RT",
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = RukuninColors.ForestGreen,
                            )
                            TextButton(onClick = { showTariffDialog = true }) {
                                Text("Rincian")
                            }
                        }
                        state.feeTypes.forEach { fee ->
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text("${fee.name} (tgl ${fee.dueDay})", style = MaterialTheme.typography.bodySmall, color = RukuninColors.CharcoalText)
                                Text(MoneyFormatter.formatIdr(fee.amount), style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold), color = RukuninColors.ForestGreen)
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text("Total Iuran Bulanan / Rumah", style = MaterialTheme.typography.labelLarge, color = RukuninColors.ForestGreen)
                            Text(
                                MoneyFormatter.formatIdr(MoneyFormatter.fromSenToDecimalString(monthlyTotalSen)),
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = RukuninColors.ForestGreen,
                            )
                        }
                    }
                }

                val selectedTotalSenForQris = openInvoices
                    .filter { it.id in state.selectedInvoiceIds }
                    .sumOf { maxOf(0L, MoneyFormatter.toSen(it.amount) - MoneyFormatter.toSen(it.paidAmount)) }
                val fallbackMonthlySen = state.feeTypes.sumOf { MoneyFormatter.toSen(it.amount) }
                val activeQrisAmountRupiah = (if (selectedTotalSenForQris > 0L) selectedTotalSenForQris else fallbackMonthlySen) / 100L
                val activeQrisAmountFormatted = MoneyFormatter.formatIdr(
                    MoneyFormatter.fromSenToDecimalString(activeQrisAmountRupiah * 100L),
                )

                val qrisPayloadBase = state.paymentSettings.qrisPayload?.trim().orEmpty()
                val qrisMeta = remember(qrisPayloadBase) {
                    if (qrisPayloadBase.isNotEmpty()) QrisDynamicConverter.validate(qrisPayloadBase).takeIf { it.valid } else null
                }
                val dynamicQrisString = remember(qrisPayloadBase, activeQrisAmountRupiah, qrisMeta) {
                    if (qrisMeta != null && activeQrisAmountRupiah > 0L) {
                        QrisDynamicConverter.generateDynamic(qrisPayloadBase, activeQrisAmountRupiah)
                    } else {
                        null
                    }
                }
                val dynamicQrisBitmap = remember(dynamicQrisString) {
                    dynamicQrisString?.let { QrisBitmapHelper.renderQrBitmap(it, 520) }
                }

                if (dynamicQrisBitmap != null || !state.paymentSettings.qrisImageUrl.isNullOrBlank() || !state.paymentSettings.bankAccountInfo.isNullOrBlank()) {
                    RukuninCard(
                        borderColor = if (dynamicQrisBitmap != null) RukuninColors.SecondaryGreen else RukuninColors.HairlineBorder,
                    ) {
                        RukuninStatusChip(
                            label = if (dynamicQrisBitmap != null) "QRIS Dinamis · Nominal Otomatis" else "Kanal Pembayaran Resmi RT",
                            icon = if (dynamicQrisBitmap != null) Icons.Rounded.Bolt else Icons.Rounded.QrCode2,
                            containerColor = RukuninColors.PrimaryTint,
                            contentColor = RukuninColors.ForestGreen,
                        )
                        Spacer(Modifier.height(10.dp))
                        if (dynamicQrisBitmap != null && dynamicQrisString != null) {
                            val merchantTitle = state.paymentSettings.qrisLabel?.takeIf { it.isNotBlank() }
                                ?: qrisMeta?.merchantName
                                ?: "QRIS Kas RT"
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .background(Color.White, RoundedCornerShape(16.dp))
                                    .border(1.dp, RukuninColors.HairlineBorder, RoundedCornerShape(16.dp))
                                    .padding(14.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text(
                                    text = merchantTitle,
                                    style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                    color = RukuninColors.ForestGreen,
                                )
                                Text(
                                    text = "Scan via DANA, GoPay, OVO, ShopeePay, atau m-Banking — nominal $activeQrisAmountFormatted langsung terisi otomatis.",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = RukuninColors.MutedSlate,
                                )
                                Spacer(Modifier.height(10.dp))
                                Image(
                                    bitmap = dynamicQrisBitmap.asImageBitmap(),
                                    contentDescription = "Kode QRIS Dinamis RT",
                                    modifier = Modifier.size(224.dp),
                                )
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    text = activeQrisAmountFormatted,
                                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                                    color = RukuninColors.ForestGreen,
                                )
                                qrisMeta?.nmid?.let { nmid ->
                                    Text("NMID: $nmid", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                                }
                                Spacer(Modifier.height(10.dp))
                                OutlinedButton(
                                    onClick = {
                                        val saved = QrisBitmapHelper.saveDynamicQrisCardToGallery(
                                            context = context,
                                            dynamicPayload = dynamicQrisString,
                                            title = merchantTitle,
                                            amountFormatted = activeQrisAmountFormatted,
                                            nmid = qrisMeta?.nmid,
                                            amountRawRupiah = activeQrisAmountRupiah,
                                        )
                                        Toast.makeText(
                                            context,
                                            if (saved) "QRIS Dinamis ($activeQrisAmountFormatted) tersimpan di Galeri!" else "Gagal menyimpan QR ke Galeri.",
                                            Toast.LENGTH_SHORT,
                                        ).show()
                                    },
                                ) {
                                    Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.size(6.dp))
                                    Text("Simpan QR Dinamis ke Galeri")
                                }
                            }
                        } else if (!state.paymentSettings.qrisImageUrl.isNullOrBlank()) {
                            DataUrlImage(
                                dataUrl = state.paymentSettings.qrisImageUrl,
                                contentDescription = "Kode QRIS RT",
                                height = 220.dp,
                            )
                            state.paymentSettings.qrisLabel?.let { lbl ->
                                Spacer(Modifier.height(6.dp))
                                Text(lbl, style = MaterialTheme.typography.labelLarge)
                            }
                        }
                        state.paymentSettings.bankAccountInfo?.let { bank ->
                            Spacer(Modifier.height(8.dp))
                            Text("Rekening Transfer: $bank", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
                        }
                    }
                }

                RukuninCard {
                    Text("Pilih Tagihan untuk Dibayar", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(8.dp))
                    if (openInvoices.isEmpty()) {
                        Text(
                            "Seluruh tagihan rumah Anda sudah lunas.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = RukuninColors.SecondaryGreen,
                        )
                    } else {
                        openInvoices.forEach { inv ->
                            val remSen = maxOf(0L, MoneyFormatter.toSen(inv.amount) - MoneyFormatter.toSen(inv.paidAmount))
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { viewModel.toggleInvoice(inv.id) }
                                    .padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Checkbox(
                                    checked = inv.id in state.selectedInvoiceIds,
                                    onCheckedChange = { viewModel.toggleInvoice(inv.id) },
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("${inv.feeName} (${inv.periodLabel})", style = MaterialTheme.typography.labelLarge)
                                    Text(
                                        "Jatuh tempo ${inv.dueDate} • Sisa ${MoneyFormatter.formatIdr(MoneyFormatter.fromSenToDecimalString(remSen))}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = RukuninColors.MutedSlate,
                                    )
                                }
                            }
                        }

                        val selectedTotalSen = openInvoices
                            .filter { it.id in state.selectedInvoiceIds }
                            .sumOf { maxOf(0L, MoneyFormatter.toSen(it.amount) - MoneyFormatter.toSen(it.paidAmount)) }
                        val selectedTotalFormatted = MoneyFormatter.formatIdr(MoneyFormatter.fromSenToDecimalString(selectedTotalSen))
                        val selectedTotalRawRupiah = (selectedTotalSen / 100L).toString()

                        Spacer(Modifier.height(10.dp))
                        RukuninCard(containerColor = RukuninColors.PrimaryTint, borderColor = RukuninColors.SecondaryGreen) {
                            Text(
                                text = "NOMINAL IURAN RESMI DITETAPKAN RT",
                                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                color = RukuninColors.ForestGreen,
                            )
                            Spacer(Modifier.height(4.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = selectedTotalFormatted,
                                    style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                                    color = RukuninColors.ForestGreen,
                                )
                                OutlinedButton(
                                    enabled = selectedTotalSen > 0,
                                    onClick = {
                                        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                        cm.setPrimaryClip(ClipData.newPlainText("Nominal Iuran RT", selectedTotalRawRupiah))
                                        Toast.makeText(context, "Nominal $selectedTotalFormatted disalin", Toast.LENGTH_SHORT).show()
                                    },
                                ) {
                                    Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(15.dp))
                                    Spacer(Modifier.size(4.dp))
                                    Text("Salin Nominal")
                                }
                            }
                            Text(
                                text = "Nominal otomatis dikunci sesuai tagihan resmi RT agar tidak salah transfer.",
                                style = MaterialTheme.typography.labelSmall,
                                color = RukuninColors.MutedSlate,
                            )
                        }
                        Spacer(Modifier.height(10.dp))

                        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                            SegmentedButton(
                                selected = state.selectedChannel == "qris_manual",
                                onClick = { viewModel.selectChannel("qris_manual") },
                                shape = SegmentedButtonDefaults.itemShape(0, 3),
                            ) { Text("QRIS") }
                            SegmentedButton(
                                selected = state.selectedChannel == "bank_transfer",
                                onClick = { viewModel.selectChannel("bank_transfer") },
                                shape = SegmentedButtonDefaults.itemShape(1, 3),
                            ) { Text("Transfer") }
                            SegmentedButton(
                                selected = state.selectedChannel == "cash",
                                onClick = { viewModel.selectChannel("cash") },
                                shape = SegmentedButtonDefaults.itemShape(2, 3),
                            ) { Text("Tunai") }
                        }

                        Spacer(Modifier.height(10.dp))
                        RukuninTextField(
                            value = state.referenceNumber,
                            onValueChange = viewModel::updateReference,
                            label = "Nomor Referensi / Catatan Transaksi",
                            placeholder = "Contoh: TRX-98123 / Transfer BCA a.n. Budi",
                        )
                        Spacer(Modifier.height(8.dp))
                        RukuninSecondaryButton(
                            text = if (state.proofDataUrl == null) "Unggah Foto Bukti Bayar (Galeri)" else "Ganti Foto Bukti (Terlampir)",
                            leadingIcon = Icons.Rounded.CloudUpload,
                            onClick = {
                                proofPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                            },
                        )
                        if (state.proofDataUrl != null) {
                            Spacer(Modifier.height(8.dp))
                            DataUrlImage(dataUrl = state.proofDataUrl, contentDescription = "Preview bukti bayar", height = 140.dp)
                        }
                        Spacer(Modifier.height(12.dp))
                        RukuninPrimaryButton(
                            text = "Kirim Konfirmasi Pembayaran",
                            leadingIcon = Icons.AutoMirrored.Rounded.Send,
                            isLoading = state.isSubmitting,
                            onClick = { viewModel.submitResidentPayment(role) },
                        )
                    }
                }

                RukuninCard {
                    Text("Riwayat Pembayaran Anda", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(8.dp))
                    if (state.payments.isEmpty()) {
                        Text("Belum ada riwayat pembayaran tercatat.", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
                    } else {
                        state.payments.forEach { pmt ->
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(MoneyFormatter.formatIdr(pmt.amount), style = MaterialTheme.typography.labelLarge)
                                Text(
                                    pmt.status.labelId,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = when (pmt.status) {
                                        PaymentStatus.VERIFIED -> RukuninColors.SecondaryGreen
                                        PaymentStatus.PENDING -> RukuninColors.WarningAmber
                                        else -> RukuninColors.EmergencyRed
                                    },
                                )
                            }
                            pmt.rejectionReason?.let { reason ->
                                Text("Alasan ditolak: $reason", style = MaterialTheme.typography.labelSmall, color = RukuninColors.EmergencyRed)
                            }
                            Spacer(Modifier.height(6.dp))
                        }
                    }
                }
            } else {
                // Staff / Treasurer / Chair View
                SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                    SegmentedButton(
                        selected = staffTab == 0,
                        onClick = { staffTab = 0 },
                        shape = SegmentedButtonDefaults.itemShape(0, 2),
                    ) { Text("Verifikasi (${state.payments.count { it.status == PaymentStatus.PENDING }})") }
                    SegmentedButton(
                        selected = staffTab == 1,
                        onClick = { staffTab = 1 },
                        shape = SegmentedButtonDefaults.itemShape(1, 2),
                    ) { Text("Tagihan (${state.invoices.size})") }
                }

                if (staffTab == 0) {
                    val canVerify = role == UserRole.RT_CHAIR || role == UserRole.TREASURER
                    if (state.payments.isEmpty()) {
                        RukuninCard {
                            Text("Belum ada transaksi pembayaran yang masuk.", color = RukuninColors.MutedSlate)
                        }
                    } else {
                        state.payments.forEach { pmt ->
                            RukuninCard {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${pmt.houseCode} • ${MoneyFormatter.formatIdr(pmt.amount)}", style = MaterialTheme.typography.titleMedium)
                                    RukuninStatusChip(
                                        label = pmt.status.labelId,
                                        icon = if (pmt.status == PaymentStatus.VERIFIED) Icons.Rounded.CheckCircle else Icons.Rounded.ReceiptLong,
                                        containerColor = if (pmt.status == PaymentStatus.VERIFIED) RukuninColors.PrimaryTint else RukuninColors.WarningTint,
                                        contentColor = if (pmt.status == PaymentStatus.VERIFIED) RukuninColors.ForestGreen else RukuninColors.WarningAmber,
                                    )
                                }
                                Text("Kanal: ${pmt.channel} ${pmt.referenceNumber?.let { "• Ref: $it" }.orEmpty()}", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                                if (!pmt.proofDataUrl.isNullOrBlank()) {
                                    Spacer(Modifier.height(8.dp))
                                    DataUrlImage(dataUrl = pmt.proofDataUrl, contentDescription = "Bukti warga", height = 160.dp)
                                }
                                if (pmt.status == PaymentStatus.PENDING && canVerify) {
                                    Spacer(Modifier.height(10.dp))
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        RukuninPrimaryButton(
                                            text = "Verifikasi",
                                            modifier = Modifier.weight(1f),
                                            isLoading = state.isSubmitting,
                                            onClick = { viewModel.verifyPayment(pmt.id, role) },
                                        )
                                        RukuninSecondaryButton(
                                            text = "Tolak",
                                            modifier = Modifier.weight(1f),
                                            enabled = !state.isSubmitting,
                                            onClick = { rejectTargetId = pmt.id },
                                        )
                                    }
                                }
                            }
                        }
                    }
                } else {
                    if (state.invoices.isEmpty()) {
                        RukuninCard {
                            Text("Belum ada tagihan iuran diterbitkan. Tekan tombol '+' di kanan bawah untuk menerbitkan.", color = RukuninColors.MutedSlate)
                        }
                    } else {
                        val canManageInvoices = role == UserRole.RT_CHAIR || role == UserRole.TREASURER
                        state.invoices.forEach { inv ->
                            val remSen = maxOf(0L, MoneyFormatter.toSen(inv.amount) - MoneyFormatter.toSen(inv.paidAmount))
                            val canEditOrDelete = canManageInvoices && MoneyFormatter.toSen(inv.paidAmount) == 0L && inv.status != InvoiceStatus.CANCELLED
                            RukuninCard {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                    Text("${inv.houseCode} • ${inv.feeName}", style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
                                    Text(inv.status.labelId, style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.SemiBold), color = RukuninColors.ForestGreen)
                                }
                                Text("${inv.periodLabel} • ${MoneyFormatter.formatIdr(inv.amount)} (Terbayar ${MoneyFormatter.formatIdr(inv.paidAmount)})", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
                                if (inv.status != InvoiceStatus.PAID && inv.status != InvoiceStatus.CANCELLED) {
                                    Spacer(Modifier.height(8.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        OutlinedButton(
                                            onClick = {
                                                val rawPhone = inv.primaryPhone?.replace(Regex("[^0-9+]"), "").orEmpty()
                                                if (rawPhone.isBlank()) {
                                                    viewModel.showFeedbackError("Nomor HP warga untuk ${inv.houseCode} belum diisi di menu Warga.")
                                                } else {
                                                    val waPhone = when {
                                                        rawPhone.startsWith("+") -> rawPhone.drop(1)
                                                        rawPhone.startsWith("0") -> "62${rawPhone.drop(1)}"
                                                        rawPhone.startsWith("62") -> rawPhone
                                                        else -> "62$rawPhone"
                                                    }
                                                    val remStr = MoneyFormatter.formatIdr(MoneyFormatter.fromSenToDecimalString(remSen))
                                                    val text = "Halo ${inv.primaryResidentName ?: "Warga"} (${inv.houseCode}), pengingat tagihan ${inv.feeName} (${inv.periodLabel}) sebesar $remStr jatuh tempo ${inv.dueDate}. Terima kasih."
                                                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$waPhone?text=${Uri.encode(text)}"))
                                                    runCatching { context.startActivity(intent) }.onFailure {
                                                        viewModel.showFeedbackError("Aplikasi WhatsApp tidak tersedia di perangkat ini.")
                                                    }
                                                }
                                            },
                                            modifier = Modifier.weight(1f),
                                        ) {
                                            Icon(Icons.AutoMirrored.Rounded.Chat, contentDescription = null, modifier = Modifier.size(16.dp), tint = RukuninColors.SecondaryGreen)
                                            Spacer(Modifier.size(6.dp))
                                            Text("Tagih WA", color = RukuninColors.SecondaryGreen)
                                        }
                                        if (canEditOrDelete) {
                                            IconButton(onClick = { editInvoiceTarget = inv }, modifier = Modifier.size(36.dp)) {
                                                Icon(Icons.Rounded.Edit, contentDescription = "Edit Tagihan", tint = RukuninColors.ForestGreen, modifier = Modifier.size(18.dp))
                                            }
                                            IconButton(onClick = { deleteInvoiceTarget = inv }, modifier = Modifier.size(36.dp)) {
                                                Icon(Icons.Rounded.Delete, contentDescription = "Hapus Tagihan", tint = RukuninColors.EmergencyRed, modifier = Modifier.size(18.dp))
                                            }
                                        }
                                    }
                                } else if (canEditOrDelete) {
                                    Row(horizontalArrangement = Arrangement.End, modifier = Modifier.fillMaxWidth()) {
                                        IconButton(onClick = { deleteInvoiceTarget = inv }, modifier = Modifier.size(34.dp)) {
                                            Icon(Icons.Rounded.Delete, contentDescription = "Hapus Tagihan", tint = RukuninColors.EmergencyRed, modifier = Modifier.size(18.dp))
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (canGenerateInvoices && !state.isLoading) {
            RukuninCircularExpandableFab(
                options = fabOptions,
                singleActionDescription = "Terbitkan tagihan periode baru",
            )
        }
    }

    cancelInvoiceTarget?.let { inv ->
        var reason by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { cancelInvoiceTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Batalkan Tagihan?", color = RukuninColors.CharcoalText) },
            text = { RukuninTextField(value = reason, onValueChange = { reason = it }, label = "Alasan pembatalan") },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.cancelInvoice(inv.id, reason, role)
                        cancelInvoiceTarget = null
                    },
                ) { Text("Batalkan Tagihan", color = RukuninColors.EmergencyRed) }
            },
            dismissButton = { TextButton(onClick = { cancelInvoiceTarget = null }) { Text("Tutup") } },
        )
    }

    deleteInvoiceTarget?.let { inv ->
        AlertDialog(
            onDismissRequest = { deleteInvoiceTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Hapus Tagihan ${inv.houseCode}?", color = RukuninColors.CharcoalText) },
            text = { Text("${inv.feeName} (${inv.periodLabel}) akan dihapus permanen.", color = RukuninColors.MutedSlate) },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.deleteInvoice(inv.id, role)
                        deleteInvoiceTarget = null
                    },
                ) { Text("Hapus", color = RukuninColors.EmergencyRed) }
            },
            dismissButton = { TextButton(onClick = { deleteInvoiceTarget = null }) { Text("Batal") } },
        )
    }

    if (showTariffDialog) {
        val monthlyTotalSen = state.feeTypes.sumOf { MoneyFormatter.toSen(it.amount) }
        AlertDialog(
            onDismissRequest = { showTariffDialog = false },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Tarif Iuran Resmi RT", color = RukuninColors.ForestGreen, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Nominal di bawah ditetapkan resmi oleh pengurus RT sehingga warga tidak perlu menanyakan besaran iuran.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RukuninColors.MutedSlate,
                    )
                    state.feeTypes.forEach { fee ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(fee.name, style = MaterialTheme.typography.labelLarge, color = RukuninColors.CharcoalText)
                                Text("Jatuh tempo tgl ${fee.dueDay} tiap bulan", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                            }
                            Text(
                                MoneyFormatter.formatIdr(fee.amount),
                                style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                color = RukuninColors.ForestGreen,
                            )
                        }
                    }
                    Spacer(Modifier.height(4.dp))
                    RukuninCard(containerColor = RukuninColors.PrimaryTint, borderColor = RukuninColors.SecondaryGreen) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Total Bulanan / Rumah", style = MaterialTheme.typography.labelLarge, color = RukuninColors.ForestGreen)
                            Text(
                                MoneyFormatter.formatIdr(MoneyFormatter.fromSenToDecimalString(monthlyTotalSen)),
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = RukuninColors.ForestGreen,
                            )
                        }
                    }
                    state.paymentSettings.bankAccountInfo?.takeIf { it.isNotBlank() }?.let { bank ->
                        Text("Rekening / E-Wallet RT: $bank", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { showTariffDialog = false }) { Text("Tutup") }
            },
        )
    }

    rejectTargetId?.let { targetId ->
        var reason by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { rejectTargetId = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Tolak Pembayaran", color = RukuninColors.CharcoalText) },
            text = {
                RukuninTextField(value = reason, onValueChange = { reason = it }, label = "Alasan penolakan")
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.rejectPayment(targetId, reason, role)
                        rejectTargetId = null
                    },
                ) { Text("Kirim Penolakan") }
            },
            dismissButton = {
                TextButton(onClick = { rejectTargetId = null }) { Text("Batal") }
            },
        )
    }
}
