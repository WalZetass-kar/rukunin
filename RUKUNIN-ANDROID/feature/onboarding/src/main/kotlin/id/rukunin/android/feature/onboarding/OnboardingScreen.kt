package id.rukunin.android.feature.onboarding

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.Apartment
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.HourglassTop
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Science
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import java.util.Locale
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.designsystem.components.RukuninBrandMark
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.components.RukuninThemeToggleIconButton
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.AuthSession

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun OnboardingRoute(
    session: AuthSession,
    allowDemoWorkspace: Boolean,
    onSessionUpdated: (AuthSession) -> Unit,
    onLoggedOut: () -> Unit,
    isDarkTheme: Boolean = false,
    onToggleTheme: () -> Unit = {},
    viewModel: OnboardingViewModel = hiltViewModel(),
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(session.user.id) {
        viewModel.prefillUser(session.user.fullName, session.user.phone)
    }

    LaunchedEffect(Unit) {
        viewModel.effects.collect { effect ->
            when (effect) {
                is OnboardingUiEffect.SessionUpdated -> onSessionUpdated(effect.session)
                OnboardingUiEffect.LoggedOut -> onLoggedOut()
            }
        }
    }

    Scaffold(containerColor = RukuninColors.OffWhiteBg) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 18.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            // Top bar with brand, theme toggle, and compact logout
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    RukuninBrandMark(modifier = Modifier.size(36.dp))
                    Column {
                        Text(
                            text = "RuangRT",
                            style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                            color = RukuninColors.CharcoalText,
                        )
                        Text(
                            text = "Pendaftaran & Akses Lingkungan",
                            style = MaterialTheme.typography.labelSmall,
                            color = RukuninColors.MutedSlate,
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    RukuninThemeToggleIconButton(
                        isDarkTheme = isDarkTheme,
                        onClick = onToggleTheme,
                    )
                    Surface(
                        onClick = viewModel::logout,
                        enabled = !state.isLoading,
                        shape = RoundedCornerShape(999.dp),
                        color = RukuninColors.PureWhite,
                        border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.Logout,
                                contentDescription = "Keluar akun",
                                tint = RukuninColors.EmergencyRed,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = "Keluar",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = RukuninColors.EmergencyRed,
                            )
                        }
                    }
                }
            }

            // Editorial greeting header
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "Halo, ${session.user.fullName}",
                    style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.CharcoalText,
                )
                Text(
                    text = "Pilih jalur masuk Anda: daftarkan lingkungan RT/RW baru sebagai pengurus, atau gabung sebagai warga dengan kode undangan.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RukuninColors.MutedSlate,
                )
            }

            // Pending Tenant Review Card (Menunggu Persetujuan Super Admin)
            if (session.pendingTenants.isNotEmpty()) {
                RukuninCard(
                    borderColor = RukuninColors.SecondaryGreen,
                    containerColor = RukuninColors.PrimaryTint,
                ) {
                    RukuninStatusChip(
                        label = "Menunggu Persetujuan Super Admin",
                        icon = Icons.Rounded.HourglassTop,
                        containerColor = RukuninColors.PureWhite,
                        contentColor = RukuninColors.ForestGreen,
                    )
                    Spacer(Modifier.height(10.dp))
                    session.pendingTenants.forEach { pt ->
                        Text(
                            text = "${pt.tenantName} (${pt.tenantCode}) • ${if (pt.status == "rejected") "Ditolak" else "Menunggu Review"}",
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = RukuninColors.CharcoalText,
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Admin RuangRT sedang meninjau pengajuan RT Anda. Tap tombol di bawah setelah disetujui.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RukuninColors.MutedSlate,
                    )
                    Spacer(Modifier.height(10.dp))
                    RukuninSecondaryButton(
                        text = if (state.isLoading) "Memeriksa Status..." else "Cek Status Persetujuan",
                        enabled = !state.isLoading,
                        onClick = viewModel::refreshPendingStatus,
                    )
                }
            }

            // Pending Join Requests Card
            if (session.pendingJoinRequests.isNotEmpty()) {
                RukuninCard(
                    borderColor = RukuninColors.WarningAmber,
                    containerColor = RukuninColors.WarningTint,
                ) {
                    RukuninStatusChip(
                        label = "Menunggu Persetujuan Pengurus RT",
                        icon = Icons.Rounded.HourglassTop,
                        containerColor = RukuninColors.PureWhite,
                        contentColor = RukuninColors.WarningAmber,
                    )
                    Spacer(Modifier.height(10.dp))
                    session.pendingJoinRequests.forEach { req ->
                        Text(
                            text = "${req.tenantName} • ${req.requestedHouseCode ?: "Rumah belum dipilih"}",
                            style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                            color = RukuninColors.CharcoalText,
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "Setelah Ketua RT menyetujui permintaan Anda, tap tombol di bawah untuk langsung masuk ke portal warga.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RukuninColors.MutedSlate,
                    )
                    Spacer(Modifier.height(10.dp))
                    RukuninSecondaryButton(
                        text = if (state.isLoading) "Memeriksa Status..." else "Cek Status Persetujuan",
                        enabled = !state.isLoading,
                        onClick = viewModel::refreshPendingStatus,
                    )
                }
            }

            // Role Path Selector (2 Cards)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(IntrinsicSize.Max),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                RolePathSelectorCard(
                    title = "Daftarkan RT Baru",
                    subtitle = "Ketua RT & Pengurus",
                    icon = Icons.Rounded.Apartment,
                    selected = state.tab == OnboardingTab.CREATE_RT,
                    onClick = { viewModel.switchTab(OnboardingTab.CREATE_RT) },
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight(),
                )
                RolePathSelectorCard(
                    title = "Gabung Kode RT",
                    subtitle = "Warga & Anggota KK",
                    icon = Icons.Rounded.Key,
                    selected = state.tab == OnboardingTab.JOIN_INVITE,
                    onClick = { viewModel.switchTab(OnboardingTab.JOIN_INVITE) },
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight(),
                )
            }

            // Main Form Card
            RukuninCard(contentPadding = PaddingValues(18.dp)) {
                if (state.tab == OnboardingTab.CREATE_RT) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                        color = RukuninColors.PrimaryTint,
                        border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.VerifiedUser,
                                    contentDescription = null,
                                    tint = RukuninColors.ForestGreen,
                                    modifier = Modifier.size(18.dp),
                                )
                                Text(
                                    text = "Anda otomatis ditetapkan sebagai Ketua RT",
                                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
                                    color = RukuninColors.ForestGreen,
                                )
                            }
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                listOf(
                                    "3 Buku Kas",
                                    "Tagihan Iuran",
                                    "Data Warga & KK",
                                    "RuangRT Siaga",
                                ).forEach { feature ->
                                    Surface(
                                        shape = RoundedCornerShape(999.dp),
                                        color = RukuninColors.PureWhite,
                                        border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
                                    ) {
                                        Text(
                                            text = feature,
                                            style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium),
                                            color = RukuninColors.CharcoalText,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Spacer(Modifier.height(16.dp))
                    FormSectionLabel("1. Identitas & Alamat Lingkungan")
                    Spacer(Modifier.height(10.dp))

                    RukuninTextField(
                        value = state.rtName,
                        onValueChange = viewModel::updateRtName,
                        label = "Nama Lingkungan (RT/RW) *",
                        placeholder = "Contoh: RT 04 / RW 07 Harmoni",
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                    )
                    Spacer(Modifier.height(10.dp))

                    RukuninTextField(
                        value = state.rtAddress,
                        onValueChange = viewModel::updateRtAddress,
                        label = "Alamat Umum / Kompleks",
                        placeholder = "Contoh: Jl. Melati Raya Blok A-C",
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                    )
                    Spacer(Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        RukuninTextField(
                            value = state.rtDistrict,
                            onValueChange = viewModel::updateRtDistrict,
                            label = "Kelurahan / Kec.",
                            placeholder = "Kec. Sukmajaya",
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                            modifier = Modifier.weight(1f),
                        )
                        RukuninTextField(
                            value = state.rtCity,
                            onValueChange = viewModel::updateRtCity,
                            label = "Kota / Kabupaten",
                            placeholder = "Kota Depok",
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                            modifier = Modifier.weight(1f),
                        )
                    }

                    Spacer(Modifier.height(16.dp))
                    FormSectionLabel("2. Kontak & Persiapan Kas")
                    Spacer(Modifier.height(10.dp))

                    RukuninTextField(
                        value = state.creatorPhone,
                        onValueChange = viewModel::updateCreatorPhone,
                        label = "Nomor HP / WhatsApp Pengurus",
                        placeholder = "0812xxxxxxxx",
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Phone,
                            imeAction = ImeAction.Done,
                        ),
                    )
                    Spacer(Modifier.height(12.dp))

                    Surface(
                        onClick = { viewModel.updateSetupDefaults(!state.setupDefaults) },
                        shape = RoundedCornerShape(12.dp),
                        color = RukuninColors.OffWhiteBg,
                        border = BorderStroke(1.dp, RukuninColors.HairlineBorder),
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Siapkan Buku Kas & Iuran Awal",
                                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = RukuninColors.CharcoalText,
                                )
                                Text(
                                    text = "Otomatis buat Kas Kebersihan, Keamanan, Sosial & jenis iuran bulanan.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = RukuninColors.MutedSlate,
                                )
                            }
                            Switch(
                                checked = state.setupDefaults,
                                onCheckedChange = viewModel::updateSetupDefaults,
                                colors = SwitchDefaults.colors(
                                    checkedThumbColor = RukuninColors.BrandWhite,
                                    checkedTrackColor = RukuninColors.BrandSecondaryGreen,
                                    checkedBorderColor = RukuninColors.BrandSecondaryGreen,
                                    uncheckedThumbColor = RukuninColors.MutedSlate,
                                    uncheckedTrackColor = RukuninColors.PureWhite,
                                    uncheckedBorderColor = RukuninColors.HairlineBorder,
                                ),
                            )
                        }
                    }

                    Spacer(Modifier.height(16.dp))
                    RukuninPrimaryButton(
                        text = "Daftarkan Lingkungan RT",
                        isLoading = state.isLoading,
                        modifier = Modifier.heightIn(min = 52.dp),
                        onClick = viewModel::createTenant,
                    )
                } else {
                    FormSectionLabel("1. Validasi Kode Undangan RT")
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "Minta kode undangan RT dari Ketua RT atau pengurus lingkungan Anda.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RukuninColors.MutedSlate,
                    )
                    Spacer(Modifier.height(10.dp))

                    RukuninTextField(
                        value = state.inviteCode,
                        onValueChange = viewModel::updateInviteCode,
                        label = "Kode Undangan RT",
                        placeholder = "Contoh: RUKUN-8F2A1C",
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                    )
                    Spacer(Modifier.height(10.dp))
                    RukuninSecondaryButton(
                        text = if (state.isLoading && state.validatedInvitation == null) "Memeriksa Kode..." else "Periksa Kode Undangan",
                        enabled = !state.isLoading,
                        onClick = viewModel::validateInvitation,
                    )

                    state.validatedInvitation?.let { inv ->
                        Spacer(Modifier.height(16.dp))
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                            color = RukuninColors.PrimaryTint,
                            border = BorderStroke(1.dp, RukuninColors.SecondaryGreen),
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.CheckCircle,
                                    contentDescription = null,
                                    tint = RukuninColors.SecondaryGreen,
                                    modifier = Modifier.size(22.dp),
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = inv.tenantName,
                                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                        color = RukuninColors.CharcoalText,
                                    )
                                    val location = listOfNotNull(inv.district, inv.city)
                                        .filter { it.isNotBlank() }
                                        .joinToString(", ")
                                    Text(
                                        text = buildString {
                                            append("Peran: ${inv.assignedRole.labelId}")
                                            if (location.isNotEmpty()) append(" • $location")
                                        },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = RukuninColors.ForestGreen,
                                    )
                                }
                            }
                        }

                        Spacer(Modifier.height(16.dp))
                        HorizontalDivider(color = RukuninColors.HairlineBorder)
                        Spacer(Modifier.height(14.dp))
                        FormSectionLabel("2. Data Warga & Rumah")
                        Spacer(Modifier.height(10.dp))

                        RukuninTextField(
                            value = state.joinFullName,
                            onValueChange = viewModel::updateJoinFullName,
                            label = "Nama Lengkap Warga *",
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                        )
                        Spacer(Modifier.height(10.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            RukuninTextField(
                                value = state.requestedHouseCode,
                                onValueChange = viewModel::updateHouseCode,
                                label = "No. Rumah / Blok",
                                placeholder = "Blok B-02",
                                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                                modifier = Modifier.weight(1f),
                            )
                            RukuninTextField(
                                value = state.joinPhone,
                                onValueChange = viewModel::updateJoinPhone,
                                label = "Nomor HP / WA",
                                placeholder = "0812xxxxxxxx",
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Phone,
                                    imeAction = ImeAction.Next,
                                ),
                                modifier = Modifier.weight(1f),
                            )
                        }
                        Spacer(Modifier.height(10.dp))

                        RukuninTextField(
                            value = state.joinNote,
                            onValueChange = viewModel::updateJoinNote,
                            label = "Catatan untuk Pengurus (Opsional)",
                            placeholder = "Contoh: Kepala keluarga / penghuni baru",
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        )
                        Spacer(Modifier.height(10.dp))

                        val onboardingContext = LocalContext.current
                        val joinLocationPermissionLauncher = rememberLauncherForActivityResult(
                            contract = ActivityResultContracts.RequestMultiplePermissions(),
                        ) { grants ->
                            val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                                grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
                            if (granted) {
                                viewModel.captureJoinHouseLocation()
                            }
                        }

                        if (state.joinLatitude != null && state.joinLongitude != null) {
                            Text(
                                text = String.format(
                                    Locale.US,
                                    "Pin lokasi rumah: %.6f, %.6f",
                                    state.joinLatitude,
                                    state.joinLongitude,
                                ),
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = RukuninColors.SecondaryGreen,
                            )
                            Spacer(Modifier.height(6.dp))
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            RukuninSecondaryButton(
                                text = if (state.isLocatingHouse) "Mengambil GPS..." else "Tandai Lokasi Rumah (GPS)",
                                enabled = !state.isLocatingHouse && !state.isLoading,
                                onClick = {
                                    val fineGranted = ContextCompat.checkSelfPermission(
                                        onboardingContext,
                                        Manifest.permission.ACCESS_FINE_LOCATION,
                                    ) == PackageManager.PERMISSION_GRANTED
                                    val coarseGranted = ContextCompat.checkSelfPermission(
                                        onboardingContext,
                                        Manifest.permission.ACCESS_COARSE_LOCATION,
                                    ) == PackageManager.PERMISSION_GRANTED
                                    if (fineGranted || coarseGranted) {
                                        viewModel.captureJoinHouseLocation()
                                    } else {
                                        joinLocationPermissionLauncher.launch(
                                            arrayOf(
                                                Manifest.permission.ACCESS_FINE_LOCATION,
                                                Manifest.permission.ACCESS_COARSE_LOCATION,
                                            ),
                                        )
                                    }
                                },
                                modifier = Modifier.weight(1f),
                            )
                            if (state.joinLatitude != null && state.joinLongitude != null) {
                                RukuninSecondaryButton(
                                    text = "Hapus Pin",
                                    onClick = viewModel::clearJoinHouseLocation,
                                    modifier = Modifier.weight(0.55f),
                                )
                            }
                        }
                        Spacer(Modifier.height(16.dp))

                        RukuninPrimaryButton(
                            text = "Kirim Permintaan Bergabung",
                            isLoading = state.isLoading,
                            modifier = Modifier.heightIn(min = 52.dp),
                            onClick = viewModel::submitJoinRequest,
                        )
                    }
                }

                state.errorMessage?.let { msg ->
                    Spacer(Modifier.height(14.dp))
                    RukuninCard(
                        borderColor = RukuninColors.EmergencyRed,
                        containerColor = RukuninColors.EmergencyTint,
                        contentPadding = PaddingValues(12.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ErrorOutline,
                                contentDescription = null,
                                tint = RukuninColors.EmergencyRedDark,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = msg,
                                color = RukuninColors.EmergencyRedDark,
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }

                state.infoMessage?.let { msg ->
                    Spacer(Modifier.height(14.dp))
                    RukuninCard(
                        borderColor = RukuninColors.SecondaryGreen,
                        containerColor = RukuninColors.PrimaryTint,
                        contentPadding = PaddingValues(12.dp),
                    ) {
                        Text(
                            text = msg,
                            color = RukuninColors.ForestGreen,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
            }

            // Secondary isolated demo workspace option
            if (allowDemoWorkspace) {
                RukuninCard(
                    contentPadding = PaddingValues(14.dp),
                    containerColor = RukuninColors.PureWhite,
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Surface(
                            modifier = Modifier.size(40.dp),
                            shape = RoundedCornerShape(10.dp),
                            color = RukuninColors.InfoTint,
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Rounded.Science,
                                    contentDescription = null,
                                    tint = RukuninColors.InfoBlue,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                        }
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Ingin coba fitur terlebih dahulu?",
                                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                color = RukuninColors.CharcoalText,
                            )
                            Text(
                                text = "Buat lingkungan demo RT 05 terisolasi dengan contoh kas & data warga.",
                                style = MaterialTheme.typography.bodySmall,
                                color = RukuninColors.MutedSlate,
                            )
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    RukuninSecondaryButton(
                        text = "Buat Workspace Demo Terisolasi",
                        enabled = !state.isLoading,
                        onClick = viewModel::createDemoWorkspace,
                    )
                }
            }

            Spacer(Modifier.height(8.dp))
        }
    }
}

@Composable
private fun RolePathSelectorCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        modifier = modifier.heightIn(min = 96.dp),
        shape = RoundedCornerShape(14.dp),
        color = if (selected) RukuninColors.PrimaryTint else RukuninColors.PureWhite,
        border = BorderStroke(
            width = if (selected) 1.5.dp else 1.dp,
            color = if (selected) RukuninColors.ForestGreen else RukuninColors.HairlineBorder,
        ),
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Surface(
                    modifier = Modifier.size(34.dp),
                    shape = RoundedCornerShape(9.dp),
                    color = if (selected) RukuninColors.BrandForestGreen else RukuninColors.OffWhiteBg,
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = icon,
                            contentDescription = null,
                            tint = if (selected) RukuninColors.BrandWhite else RukuninColors.ForestGreen,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
                if (selected) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = "Dipilih",
                        tint = RukuninColors.ForestGreen,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = RukuninColors.CharcoalText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = if (selected) RukuninColors.ForestGreen else RukuninColors.MutedSlate,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
private fun FormSectionLabel(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
        color = RukuninColors.ForestGreen,
    )
}
