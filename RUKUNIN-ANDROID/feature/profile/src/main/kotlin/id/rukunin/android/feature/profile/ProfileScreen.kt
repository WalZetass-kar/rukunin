package id.rukunin.android.feature.profile

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material.icons.rounded.Save
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.material.icons.rounded.HomeWork
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.core.content.ContextCompat
import java.util.Locale
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.common.QrisDynamicConverter
import id.rukunin.android.core.designsystem.components.DataUrlImage
import id.rukunin.android.core.designsystem.components.ImageDataUrlCodec
import id.rukunin.android.core.designsystem.components.QrisBitmapHelper
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninMenuListItem
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.components.RukuninSubScreenTopBar
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.AuthSession

private enum class ResidentProfileSubPage {
    MENU,
    EDIT_PROFILE,
    SWITCH_TENANT,
}

@Composable
fun ProfileRoute(
    session: AuthSession,
    onRefreshSession: () -> Unit,
    onSwitchTenant: (String) -> Unit,
    onLogout: () -> Unit,
    isDarkTheme: Boolean = false,
    themeMode: String = "system",
    onSelectThemeMode: ((String) -> Unit)? = null,
    onToggleDarkLight: (() -> Unit)? = null,
    viewModel: ProfileViewModel = hiltViewModel(),
) {
    var subPage by remember { mutableStateOf(ResidentProfileSubPage.MENU) }
    var showLogoutConfirm by remember { mutableStateOf(false) }
    val active = session.activeMembership!!

    LaunchedEffect(session.user.id, active.tenantId) {
        viewModel.init(session.user.fullName, session.user.phone, active.role)
    }

    when (subPage) {
        ResidentProfileSubPage.MENU -> {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                Text("Profil & Akun", style = MaterialTheme.typography.headlineSmall)

                AccountSummaryHeaderCard(session = session)

                RukuninCard(contentPadding = PaddingValues(0.dp)) {
                    RukuninMenuListItem(
                        title = "Profil & Nomor HP",
                        subtitle = "Ubah nama tampilan dan nomor telepon",
                        icon = Icons.Rounded.Person,
                        onClick = { subPage = ResidentProfileSubPage.EDIT_PROFILE },
                        showDivider = session.memberships.size > 1,
                    )
                    if (session.memberships.size > 1) {
                        RukuninMenuListItem(
                            title = "Pindah Lingkungan RT",
                            subtitle = "${session.memberships.size} lingkungan terdaftar",
                            icon = Icons.Rounded.SwapHoriz,
                            onClick = { subPage = ResidentProfileSubPage.SWITCH_TENANT },
                            showDivider = false,
                        )
                    }
                }

                if (onSelectThemeMode != null && onToggleDarkLight != null) {
                    id.rukunin.android.core.designsystem.components.RukuninAppearanceCard(
                        isDarkTheme = isDarkTheme,
                        themeMode = themeMode,
                        onSelectThemeMode = onSelectThemeMode,
                        onToggleDarkLight = onToggleDarkLight,
                    )
                }

                RukuninCard(contentPadding = PaddingValues(0.dp)) {
                    RukuninMenuListItem(
                        title = "Keluar Akun",
                        subtitle = "Akhiri sesi login pada perangkat ini",
                        icon = Icons.AutoMirrored.Rounded.Logout,
                        isDestructive = true,
                        onClick = { showLogoutConfirm = true },
                        showDivider = false,
                    )
                }
            }
        }

        ResidentProfileSubPage.EDIT_PROFILE -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Profil & Nomor HP",
                onBackClick = { subPage = ResidentProfileSubPage.MENU },
            )
            ProfileEditContent(
                session = session,
                onRefreshSession = onRefreshSession,
                viewModel = viewModel,
            )
        }

        ResidentProfileSubPage.SWITCH_TENANT -> Column(modifier = Modifier.fillMaxSize()) {
            RukuninSubScreenTopBar(
                title = "Pindah Lingkungan RT",
                onBackClick = { subPage = ResidentProfileSubPage.MENU },
            )
            TenantSwitchContent(
                session = session,
                onSwitchTenant = {
                    onSwitchTenant(it)
                    subPage = ResidentProfileSubPage.MENU
                },
            )
        }
    }

    if (showLogoutConfirm) {
        LogoutConfirmationDialog(
            onConfirm = {
                showLogoutConfirm = false
                onLogout()
            },
            onDismiss = { showLogoutConfirm = false },
        )
    }
}

@Composable
fun AccountSummaryHeaderCard(session: AuthSession) {
    val active = session.activeMembership!!
    RukuninCard {
        RukuninStatusChip(
            label = "${active.tenantName} • ${active.role.labelId}",
            icon = Icons.Rounded.AccountCircle,
            containerColor = RukuninColors.PrimaryTint,
            contentColor = RukuninColors.ForestGreen,
        )
        Spacer(Modifier.height(10.dp))
        Text(
            text = session.user.fullName,
            style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
        )
        Text(
            text = session.user.email,
            style = MaterialTheme.typography.bodyMedium,
            color = RukuninColors.MutedSlate,
        )
        session.linkedResident?.let { res ->
            Spacer(Modifier.height(4.dp))
            Text(
                text = "Rumah: ${res.houseCode}",
                style = MaterialTheme.typography.labelSmall,
                color = RukuninColors.ForestGreen,
            )
        }
    }
}

@Composable
fun ProfileEditContent(
    session: AuthSession,
    onRefreshSession: () -> Unit,
    viewModel: ProfileViewModel = hiltViewModel(),
) {
    val active = session.activeMembership!!
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions(),
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            viewModel.captureCurrentHouseLocation()
        }
    }

    LaunchedEffect(session.user.id, active.tenantId, session.linkedResident?.latitude, session.linkedResident?.longitude) {
        viewModel.init(
            session.user.fullName,
            session.user.phone,
            active.role,
            session.linkedResident?.latitude,
            session.linkedResident?.longitude,
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        state.errorMessage?.let {
            RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
                Text(it, color = RukuninColors.EmergencyRedDark)
            }
        }
        state.message?.let {
            RukuninCard(borderColor = RukuninColors.SecondaryGreen, containerColor = RukuninColors.PrimaryTint) {
                Text(it, color = RukuninColors.ForestGreen)
            }
        }

        RukuninCard {
            Text("Informasi Pribadi", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(6.dp))
            Text("Email akun: ${session.user.email}", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
            Spacer(Modifier.height(12.dp))
            RukuninTextField(value = state.fullName, onValueChange = viewModel::updateFullName, label = "Nama Lengkap", placeholder = "Contoh: Budi Santoso", required = true)
            Spacer(Modifier.height(10.dp))
            RukuninTextField(value = state.phone, onValueChange = viewModel::updatePhone, label = "Nomor HP / WhatsApp", placeholder = "Contoh: 0812xxxxxxxx")
            Spacer(Modifier.height(14.dp))
            RukuninPrimaryButton(
                text = "Simpan Profil",
                leadingIcon = Icons.Rounded.Save,
                isLoading = state.isSaving,
                onClick = { viewModel.saveProfile(onRefreshSession) },
            )
        }

        RukuninCard {
            Text("Ubah Kata Sandi Akun", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(4.dp))
            Text(
                "Ganti kata sandi bawaan (misal password123) dengan kata sandi pribadi Anda agar akun tetap aman.",
                style = MaterialTheme.typography.labelSmall,
                color = RukuninColors.MutedSlate,
            )
            Spacer(Modifier.height(10.dp))
            RukuninTextField(
                value = state.currentPassword,
                onValueChange = viewModel::updateCurrentPassword,
                label = "Kata Sandi Saat Ini",
                placeholder = "Contoh: password123",
                required = true,
                visualTransformation = PasswordVisualTransformation(),
            )
            Spacer(Modifier.height(8.dp))
            RukuninTextField(
                value = state.newPassword,
                onValueChange = viewModel::updateNewPassword,
                label = "Kata Sandi Baru",
                placeholder = "Minimal 6 karakter",
                required = true,
                visualTransformation = PasswordVisualTransformation(),
            )
            Spacer(Modifier.height(8.dp))
            RukuninTextField(
                value = state.confirmPassword,
                onValueChange = viewModel::updateConfirmPassword,
                label = "Ulangi Kata Sandi Baru",
                placeholder = "Ketik ulang kata sandi baru",
                required = true,
                visualTransformation = PasswordVisualTransformation(),
            )
            Spacer(Modifier.height(12.dp))
            RukuninPrimaryButton(
                text = "Simpan Kata Sandi Baru",
                leadingIcon = Icons.Rounded.Key,
                isLoading = state.isChangingPassword,
                onClick = viewModel::changePassword,
            )
        }

        session.linkedResident?.let { res ->
            RukuninCard {
                Text("Titik Lokasi Rumah (${res.houseCode})", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "Tandai posisi GPS rumah Anda agar Ketua/Pengurus RT mudah menemukan lokasi rumah saat kunjungan atau kondisi darurat.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(10.dp))
                val lat = state.houseLatitude
                val lng = state.houseLongitude
                if (lat != null && lng != null) {
                    Text(
                        text = String.format(Locale.US, "Koordinat: %.6f, %.6f", lat, lng),
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RukuninColors.SecondaryGreen,
                    )
                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        RukuninSecondaryButton(
                            text = "Buka Peta",
                            onClick = {
                                val uri = Uri.parse("https://www.google.com/maps?q=$lat,$lng")
                                context.startActivity(Intent(Intent.ACTION_VIEW, uri))
                            },
                            modifier = Modifier.weight(1f),
                        )
                        RukuninSecondaryButton(
                            text = "Hapus Pin",
                            onClick = viewModel::clearHouseLocationDraft,
                            modifier = Modifier.weight(1f),
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                } else {
                    Text(
                        text = "Belum ada koordinat rumah tersimpan.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                }

                RukuninSecondaryButton(
                    text = if (state.isLocatingHouse) "Mengambil GPS..." else "Ambil Lokasi GPS Saat Ini",
                    leadingIcon = Icons.Rounded.MyLocation,
                    enabled = !state.isLocatingHouse && !state.isSaving,
                    onClick = {
                        val fineGranted = ContextCompat.checkSelfPermission(
                            context,
                            Manifest.permission.ACCESS_FINE_LOCATION,
                        ) == PackageManager.PERMISSION_GRANTED
                        val coarseGranted = ContextCompat.checkSelfPermission(
                            context,
                            Manifest.permission.ACCESS_COARSE_LOCATION,
                        ) == PackageManager.PERMISSION_GRANTED
                        if (fineGranted || coarseGranted) {
                            viewModel.captureCurrentHouseLocation()
                        } else {
                            locationPermissionLauncher.launch(
                                arrayOf(
                                    Manifest.permission.ACCESS_FINE_LOCATION,
                                    Manifest.permission.ACCESS_COARSE_LOCATION,
                                ),
                            )
                        }
                    },
                )
                Spacer(Modifier.height(8.dp))
                RukuninPrimaryButton(
                    text = "Simpan Lokasi Rumah",
                    leadingIcon = Icons.Rounded.Save,
                    isLoading = state.isSaving,
                    onClick = { viewModel.saveHouseLocation(onRefreshSession) },
                )
            }
        }
    }
}

@Composable
fun QrisSettingsContent(
    session: AuthSession,
    viewModel: ProfileViewModel = hiltViewModel(),
) {
    val active = session.activeMembership!!
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current

    val qrisPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            val encoded = ImageDataUrlCodec.encodeUriToDataUrl(context, uri)
            val decoded = QrisBitmapHelper.decodeQrisFromUri(context, uri)
            if (encoded != null) {
                viewModel.updateQrisFromDecodedUpload(encoded, decoded)
            }
        }
    }

    val payloadInfo = remember(state.qrisPayload) {
        val raw = state.qrisPayload.trim()
        if (raw.isEmpty()) null else QrisDynamicConverter.validate(raw)
    }
    val previewDynamicPayload = remember(state.qrisPayload, payloadInfo?.valid) {
        if (payloadInfo?.valid == true) {
            QrisDynamicConverter.generateDynamic(state.qrisPayload, 50_000L)
        } else {
            null
        }
    }
    val previewQrBitmap = remember(previewDynamicPayload) {
        previewDynamicPayload?.let { QrisBitmapHelper.renderQrBitmap(it, 480) }
    }

    LaunchedEffect(session.user.id, active.tenantId) {
        viewModel.init(session.user.fullName, session.user.phone, active.role)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        state.errorMessage?.let {
            RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
                Text(it, color = RukuninColors.EmergencyRedDark)
            }
        }
        state.message?.let {
            RukuninCard(borderColor = RukuninColors.SecondaryGreen, containerColor = RukuninColors.PrimaryTint) {
                Text(it, color = RukuninColors.ForestGreen)
            }
        }

        RukuninCard {
            Text("QRIS Dinamis & Rekening Bank RT", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(4.dp))
            Text(
                "Unggah gambar QRIS statis RT (DANA Bisnis, GoPay Merchant, BRI, BCA, dll.) — RuangRT otomatis mengonversinya menjadi QRIS Dinamis agar nominal iuran warga langsung terisi otomatis saat di-scan.",
                style = MaterialTheme.typography.labelSmall,
                color = RukuninColors.MutedSlate,
            )
            Spacer(Modifier.height(12.dp))

            if (payloadInfo?.valid == true) {
                RukuninStatusChip(
                    label = "QRIS Dinamis Aktif · ${payloadInfo.merchantName ?: "Merchant Valid"}",
                    icon = Icons.Rounded.CheckCircle,
                    containerColor = RukuninColors.PrimaryTint,
                    contentColor = RukuninColors.ForestGreen,
                )
                Spacer(Modifier.height(10.dp))
                if (previewQrBitmap != null) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color.White, RoundedCornerShape(16.dp))
                            .border(1.dp, RukuninColors.HairlineBorder, RoundedCornerShape(16.dp))
                            .padding(14.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text(
                            text = "Pratinjau QRIS Dinamis (Contoh Rp50.000)",
                            style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold),
                            color = RukuninColors.ForestGreen,
                        )
                        Spacer(Modifier.height(8.dp))
                        Image(
                            bitmap = previewQrBitmap.asImageBitmap(),
                            contentDescription = "Pratinjau QRIS Dinamis",
                            modifier = Modifier.size(200.dp),
                        )
                        payloadInfo.nmid?.let { nmid ->
                            Spacer(Modifier.height(4.dp))
                            Text("NMID: $nmid", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                }
            } else if (!state.qrisImageUrl.isNullOrBlank()) {
                DataUrlImage(dataUrl = state.qrisImageUrl, contentDescription = "QRIS RT", height = 220.dp)
                Spacer(Modifier.height(10.dp))
            }

            if (payloadInfo != null && !payloadInfo.valid) {
                RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
                    Text(
                        "Payload QRIS tidak valid: ${payloadInfo.error ?: "Periksa kembali format EMVCo."}",
                        style = MaterialTheme.typography.labelSmall,
                        color = RukuninColors.EmergencyRedDark,
                    )
                }
                Spacer(Modifier.height(10.dp))
            }

            RukuninSecondaryButton(
                text = if (state.qrisImageUrl.isNullOrBlank()) "Upload Gambar QRIS (Auto-Dinamis)" else "Ganti Gambar QRIS",
                leadingIcon = Icons.Rounded.CloudUpload,
                onClick = { qrisPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
            )
            Spacer(Modifier.height(10.dp))
            RukuninTextField(
                value = state.qrisLabel,
                onValueChange = viewModel::updateQrisLabel,
                label = "Label / Nama Merchant QRIS",
                placeholder = "Contoh: QRIS Kas RT 01 Perumahan Indah Sari",
            )
            Spacer(Modifier.height(10.dp))
            RukuninTextField(
                value = state.qrisPayload,
                onValueChange = viewModel::updateQrisPayload,
                label = "Kode Payload QRIS Statis (Otomatis / Opsional)",
                placeholder = "Otomatis terisi saat upload gambar QRIS yang jelas, atau tempel string EMVCo 000201...",
                singleLine = false,
            )
            Spacer(Modifier.height(10.dp))
            RukuninTextField(
                value = state.bankAccountInfo,
                onValueChange = viewModel::updateBankInfo,
                label = "Info Rekening Bank RT",
                placeholder = "Contoh: BRI 1234-01-000123-53-1 a.n. Kas RT 01",
                singleLine = false,
            )
            Spacer(Modifier.height(14.dp))
            RukuninPrimaryButton(
                text = "Simpan Kanal Pembayaran RT",
                leadingIcon = Icons.Rounded.Save,
                isLoading = state.isSaving,
                onClick = viewModel::savePaymentSettings,
            )
        }
    }
}

@Composable
fun TenantSwitchContent(
    session: AuthSession,
    onSwitchTenant: (String) -> Unit,
) {
    val active = session.activeMembership!!
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = "Pilih lingkungan RT/RW aktif untuk ditampilkan di dashboard dan transaksi.",
            style = MaterialTheme.typography.bodyMedium,
            color = RukuninColors.MutedSlate,
        )
        session.memberships.forEach { m ->
            val isActive = m.tenantId == active.tenantId
            RukuninCard(borderColor = if (isActive) RukuninColors.SecondaryGreen else RukuninColors.HairlineBorder) {
                RukuninStatusChip(
                    label = if (isActive) "Aktif Saat Ini" else m.role.labelId,
                    icon = Icons.Rounded.HomeWork,
                    containerColor = if (isActive) RukuninColors.PrimaryTint else RukuninColors.OffWhiteBg,
                    contentColor = RukuninColors.ForestGreen,
                )
                Spacer(Modifier.height(8.dp))
                Text(m.tenantName, style = MaterialTheme.typography.titleMedium)
                Text("Kode: ${m.tenantCode} • Peran: ${m.role.labelId}", style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                if (!isActive) {
                    Spacer(Modifier.height(10.dp))
                    RukuninPrimaryButton(
                        text = "Masuk ke Lingkungan Ini",
                        onClick = { onSwitchTenant(m.tenantId) },
                    )
                }
            }
        }
    }
}

@Composable
fun LogoutConfirmationDialog(
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Keluar dari Akun RuangRT?") },
        text = { Text("Anda harus masuk kembali menggunakan email dan kata sandi untuk mengakses data RT.") },
        confirmButton = {
            TextButton(onClick = onConfirm) {
                Text("Ya, Keluar", color = RukuninColors.EmergencyRed)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Batal")
            }
        },
    )
}
