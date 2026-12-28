package id.rukunin.android.feature.residents

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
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
import androidx.core.content.ContextCompat
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import id.rukunin.android.core.common.MoneyFormatter
import id.rukunin.android.core.designsystem.components.FabMenuOption
import id.rukunin.android.core.designsystem.components.RukuninCard
import id.rukunin.android.core.designsystem.components.RukuninCircularExpandableFab
import id.rukunin.android.core.designsystem.components.RukuninListSkeleton
import id.rukunin.android.core.designsystem.components.RukuninPrimaryButton
import id.rukunin.android.core.designsystem.components.RukuninSecondaryButton
import id.rukunin.android.core.designsystem.components.RukuninStatusChip
import id.rukunin.android.core.designsystem.components.RukuninSubScreenTopBar
import id.rukunin.android.core.designsystem.components.RukuninTextField
import id.rukunin.android.core.designsystem.theme.RukuninColors
import id.rukunin.android.domain.model.Household
import id.rukunin.android.domain.model.ResidentSummary
import java.util.Locale

private enum class ResidentsFormMode { LIST, HOUSEHOLD_FORM, RESIDENT_FORM }
private enum class ResidentsTab { LIST, MAP }

@Composable
fun ResidentsRoute(
    quickAddNonce: Int = 0,
    showHeader: Boolean = true,
    initialShowMap: Boolean = false,
    tenantId: String = "",
    tenantLabel: String = "",
    canEditPin: Boolean = true,
    onQuickAddConsumed: () -> Unit = {},
    viewModel: ResidentsViewModel = hiltViewModel(),
) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var activeTab by remember(initialShowMap) {
        mutableStateOf(if (initialShowMap) ResidentsTab.MAP else ResidentsTab.LIST)
    }
    var formMode by remember { mutableStateOf(ResidentsFormMode.LIST) }
    var editingHousehold by remember { mutableStateOf<Household?>(null) }
    var targetHouseholdForResident by remember { mutableStateOf<Household?>(null) }
    var editingResident by remember { mutableStateOf<ResidentSummary?>(null) }
    var deleteHouseholdTarget by remember { mutableStateOf<Household?>(null) }
    var deleteResidentTarget by remember { mutableStateOf<ResidentSummary?>(null) }
    var pendingLocationCallback by remember { mutableStateOf<((Double, Double) -> Unit)?>(null) }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions(),
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        val callback = pendingLocationCallback
        pendingLocationCallback = null
        if (granted && callback != null) {
            viewModel.captureCurrentLocation(callback)
        }
    }

    val requestCurrentGps: ((Double, Double) -> Unit) -> Unit = { onCaptured ->
        val fineGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION,
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION,
        ) == PackageManager.PERMISSION_GRANTED
        if (fineGranted || coarseGranted) {
            viewModel.captureCurrentLocation(onCaptured)
        } else {
            pendingLocationCallback = onCaptured
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                ),
            )
        }
    }

    LaunchedEffect(tenantId) {
        viewModel.load()
    }

    LaunchedEffect(quickAddNonce) {
        if (quickAddNonce > 0) {
            editingHousehold = null
            formMode = ResidentsFormMode.HOUSEHOLD_FORM
            onQuickAddConsumed()
        }
    }

    val filtered = remember(state.households, state.query) {
        val q = state.query.trim().lowercase()
        if (q.isEmpty()) state.households
        else state.households.filter { hh ->
            hh.houseCode.lowercase().contains(q) ||
                hh.addressDetail.orEmpty().lowercase().contains(q) ||
                hh.residents.any {
                    it.fullName.lowercase().contains(q) ||
                        it.nik.orEmpty().contains(q) ||
                        it.noKk.orEmpty().contains(q) ||
                        it.phone.orEmpty().lowercase().contains(q)
                }
        }
    }

    val fabOptions = remember(state.households) {
        buildList {
            add(
                FabMenuOption(
                    id = "add_household",
                    title = "Tambah Rumah Baru",
                    subtitle = "Daftarkan blok rumah & kepala keluarga",
                    icon = Icons.Rounded.Home,
                    onClick = {
                        editingHousehold = null
                        formMode = ResidentsFormMode.HOUSEHOLD_FORM
                    },
                ),
            )
            if (state.households.isNotEmpty()) {
                add(
                    FabMenuOption(
                        id = "add_resident",
                        title = "Tambah Anggota Keluarga",
                        subtitle = "Tambahkan penghuni lengkap dengan NIK/KK",
                        icon = Icons.Rounded.PersonAdd,
                        onClick = {
                            targetHouseholdForResident = null
                            editingResident = null
                            formMode = ResidentsFormMode.RESIDENT_FORM
                        },
                    ),
                )
            }
        }
    }

    if (formMode == ResidentsFormMode.HOUSEHOLD_FORM) {
        HouseholdFullFormPage(
            editing = editingHousehold,
            isSubmitting = state.isSubmitting,
            isLocating = state.isLocating,
            errorMessage = state.errorMessage,
            onBack = { formMode = ResidentsFormMode.LIST },
            onRequestGps = requestCurrentGps,
            onSaveCreate = { code, addr, occ, lat, lng, resName, phone, nik, noKk, bPlace, bDate, gender, job, rStat ->
                viewModel.createHousehold(
                    houseCode = code,
                    address = addr,
                    occupancyStatus = occ,
                    latitude = lat,
                    longitude = lng,
                    residentName = resName,
                    phone = phone,
                    nik = nik,
                    noKk = noKk,
                    birthPlace = bPlace,
                    birthDate = bDate,
                    gender = gender,
                    occupation = job,
                    residencyStatus = rStat,
                )
                formMode = ResidentsFormMode.LIST
            },
            onSaveUpdate = { id, code, addr, occ, lat, lng ->
                viewModel.updateHousehold(id, code, addr, occ, lat, lng)
                formMode = ResidentsFormMode.LIST
            },
        )
        return
    }

    if (formMode == ResidentsFormMode.RESIDENT_FORM && state.households.isNotEmpty()) {
        ResidentFullFormPage(
            households = state.households,
            initialHousehold = targetHouseholdForResident ?: state.households.first(),
            editing = editingResident,
            isSubmitting = state.isSubmitting,
            errorMessage = state.errorMessage,
            onBack = { formMode = ResidentsFormMode.LIST },
            onSaveCreate = { hhId, fullName, phone, rel, primary, nik, noKk, bPlace, bDate, gender, job, rStat ->
                viewModel.addResident(
                    householdId = hhId,
                    fullName = fullName,
                    phone = phone,
                    relationship = rel,
                    isPrimaryPayer = primary,
                    nik = nik,
                    noKk = noKk,
                    birthPlace = bPlace,
                    birthDate = bDate,
                    gender = gender,
                    occupation = job,
                    residencyStatus = rStat,
                )
                formMode = ResidentsFormMode.LIST
            },
            onSaveUpdate = { id, fullName, phone, rel, status, primary, nik, noKk, bPlace, bDate, gender, job, rStat ->
                viewModel.updateResident(
                    residentId = id,
                    fullName = fullName,
                    phone = phone,
                    relationship = rel,
                    status = status,
                    isPrimaryPayer = primary,
                    nik = nik,
                    noKk = noKk,
                    birthPlace = bPlace,
                    birthDate = bDate,
                    gender = gender,
                    occupation = job,
                    residencyStatus = rStat,
                )
                formMode = ResidentsFormMode.LIST
            },
        )
        return
    }

    Box(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 92.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            if (showHeader) {
                Column {
                    Text("Warga & Rumah Tangga", style = MaterialTheme.typography.headlineSmall)
                    Text(
                        text = "${state.households.size} unit rumah tercatat",
                        style = MaterialTheme.typography.bodyMedium,
                        color = RukuninColors.MutedSlate,
                    )
                }
            } else {
                Text(
                    text = "${state.households.size} unit rumah tercatat",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RukuninColors.MutedSlate,
                )
            }

            Row(
                modifier = Modifier.horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilterChip(
                    selected = activeTab == ResidentsTab.LIST,
                    onClick = { activeTab = ResidentsTab.LIST },
                    leadingIcon = { Icon(Icons.Rounded.Home, contentDescription = null, modifier = Modifier.size(16.dp)) },
                    label = { Text("Daftar Rumah (${filtered.size})") },
                )
                FilterChip(
                    selected = activeTab == ResidentsTab.MAP,
                    onClick = { activeTab = ResidentsTab.MAP },
                    leadingIcon = { Icon(Icons.Rounded.Map, contentDescription = null, modifier = Modifier.size(16.dp)) },
                    label = {
                        val pinCount = filtered.count { it.latitude != null && it.longitude != null }
                        Text("Peta Rumah ($pinCount/${filtered.size})")
                    },
                )
            }

            RukuninTextField(
                value = state.query,
                onValueChange = viewModel::updateSearch,
                label = "Cari nama, NIK, No. KK, blok, atau alamat",
                placeholder = "Misal: B-02, Agus, atau 3275...",
            )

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
            } else if (activeTab == ResidentsTab.MAP) {
                HouseMapSection(
                    tenantLabel = tenantLabel,
                    households = filtered,
                    allHouseholdsCount = state.households.size,
                    canEditPin = canEditPin,
                    isSubmitting = state.isSubmitting,
                    isLocating = state.isLocating,
                    onRequestGpsPin = { hhId ->
                        requestCurrentGps { lat, lng ->
                            viewModel.updateHouseholdLocation(hhId, lat, lng)
                        }
                    },
                    onSaveLocation = { hhId, lat, lng ->
                        viewModel.updateHouseholdLocation(hhId, lat, lng)
                    },
                )
            } else if (filtered.isEmpty()) {
                RukuninCard {
                    Text(
                        text = if (state.query.isBlank()) "Belum ada data rumah tangga terdaftar." else "Tidak ada rumah atau warga yang cocok dengan pencarian.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = RukuninColors.MutedSlate,
                    )
                    if (state.query.isNotBlank()) {
                        Spacer(Modifier.height(10.dp))
                        RukuninSecondaryButton(text = "Reset Pencarian", onClick = { viewModel.updateSearch("") })
                    }
                }
            } else {
                filtered.forEach { hh ->
                    val hasArrears = MoneyFormatter.toSen(hh.outstandingAmount) > 0L
                    RukuninCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RukuninStatusChip(
                                label = hh.houseCode,
                                icon = Icons.Rounded.Home,
                                containerColor = RukuninColors.PrimaryTint,
                                contentColor = RukuninColors.ForestGreen,
                            )
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = if (hasArrears) MoneyFormatter.formatIdr(hh.outstandingAmount) else "Lunas",
                                    style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.SemiBold),
                                    color = if (hasArrears) RukuninColors.WarningAmber else RukuninColors.SecondaryGreen,
                                )
                                IconButton(
                                    onClick = {
                                        editingHousehold = hh
                                        formMode = ResidentsFormMode.HOUSEHOLD_FORM
                                    },
                                    modifier = Modifier.size(34.dp),
                                ) {
                                    Icon(Icons.Rounded.Edit, contentDescription = "Edit Rumah", tint = RukuninColors.ForestGreen, modifier = Modifier.size(18.dp))
                                }
                                IconButton(
                                    onClick = { deleteHouseholdTarget = hh },
                                    modifier = Modifier.size(34.dp),
                                ) {
                                    Icon(Icons.Rounded.Delete, contentDescription = "Hapus Rumah", tint = RukuninColors.EmergencyRed, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                        hh.addressDetail?.let { addr ->
                            Spacer(Modifier.height(4.dp))
                            Text(addr, style = MaterialTheme.typography.labelSmall, color = RukuninColors.MutedSlate)
                        }
                        if (hh.latitude != null && hh.longitude != null) {
                            Spacer(Modifier.height(4.dp))
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.LocationOn,
                                    contentDescription = null,
                                    tint = RukuninColors.SecondaryGreen,
                                    modifier = Modifier.size(14.dp),
                                )
                                Text(
                                    text = String.format(Locale.US, "Pin peta: %.5f, %.5f", hh.latitude, hh.longitude),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = RukuninColors.SecondaryGreen,
                                )
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        if (hh.residents.isEmpty()) {
                            Text("Belum ada data penghuni.", style = MaterialTheme.typography.bodyMedium, color = RukuninColors.MutedSlate)
                        } else {
                            hh.residents.forEachIndexed { idx, res ->
                                if (idx > 0) {
                                    HorizontalDivider(thickness = 1.dp, color = RukuninColors.HairlineBorder, modifier = Modifier.padding(vertical = 6.dp))
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "${res.fullName}${if (res.isPrimaryPayer) " ★" else ""}",
                                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        )
                                        val meta = listOfNotNull(
                                            res.relationship ?: "Warga",
                                            res.residencyStatus?.replaceFirstChar { it.uppercase() },
                                            res.nik?.let { "NIK $it" },
                                        ).joinToString(" • ")
                                        Text(
                                            text = meta,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = RukuninColors.MutedSlate,
                                        )
                                    }
                                    Row {
                                        IconButton(
                                            onClick = {
                                                targetHouseholdForResident = hh
                                                editingResident = res
                                                formMode = ResidentsFormMode.RESIDENT_FORM
                                            },
                                            modifier = Modifier.size(32.dp),
                                        ) {
                                            Icon(Icons.Rounded.Edit, contentDescription = "Edit Warga", tint = RukuninColors.ForestGreen, modifier = Modifier.size(16.dp))
                                        }
                                        IconButton(
                                            onClick = { deleteResidentTarget = res },
                                            modifier = Modifier.size(32.dp),
                                        ) {
                                            Icon(Icons.Rounded.Delete, contentDescription = "Hapus Warga", tint = RukuninColors.EmergencyRed, modifier = Modifier.size(16.dp))
                                        }
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        RukuninSecondaryButton(
                            text = "Tambah Anggota Keluarga",
                            onClick = {
                                targetHouseholdForResident = hh
                                editingResident = null
                                formMode = ResidentsFormMode.RESIDENT_FORM
                            },
                        )
                    }
                }
            }
        }

        if (activeTab == ResidentsTab.LIST) {
            RukuninCircularExpandableFab(
                options = fabOptions,
                singleActionDescription = "Menu tambah warga atau rumah",
            )
        }
    }

    deleteHouseholdTarget?.let { hh ->
        AlertDialog(
            onDismissRequest = { deleteHouseholdTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Hapus Rumah ${hh.houseCode}?", color = RukuninColors.CharcoalText) },
            text = { Text("Penghuni dan rumah ini akan dihapus jika tidak memiliki tagihan aktif.", color = RukuninColors.MutedSlate) },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.deleteHousehold(hh.id)
                        deleteHouseholdTarget = null
                    },
                ) { Text("Hapus", color = RukuninColors.EmergencyRed) }
            },
            dismissButton = {
                TextButton(onClick = { deleteHouseholdTarget = null }) { Text("Batal") }
            },
        )
    }

    deleteResidentTarget?.let { res ->
        AlertDialog(
            onDismissRequest = { deleteResidentTarget = null },
            containerColor = RukuninColors.PureWhite,
            title = { Text("Hapus Data Warga?", color = RukuninColors.CharcoalText) },
            text = { Text("Data kependudukan atas nama ${res.fullName} akan dihapus.", color = RukuninColors.MutedSlate) },
            confirmButton = {
                TextButton(
                    onClick = {
                        viewModel.deleteResident(res.id)
                        deleteResidentTarget = null
                    },
                ) { Text("Hapus", color = RukuninColors.EmergencyRed) }
            },
            dismissButton = {
                TextButton(onClick = { deleteResidentTarget = null }) { Text("Batal") }
            },
        )
    }
}

@Composable
private fun HouseholdFullFormPage(
    editing: Household?,
    isSubmitting: Boolean,
    isLocating: Boolean,
    errorMessage: String?,
    onBack: () -> Unit,
    onRequestGps: ((Double, Double) -> Unit) -> Unit,
    onSaveCreate: (
        houseCode: String,
        address: String,
        occupancyStatus: String,
        latitude: Double?,
        longitude: Double?,
        residentName: String,
        phone: String,
        nik: String?,
        noKk: String?,
        birthPlace: String?,
        birthDate: String?,
        gender: String?,
        occupation: String?,
        residencyStatus: String?,
    ) -> Unit,
    onSaveUpdate: (
        householdId: String,
        houseCode: String,
        address: String,
        occupancyStatus: String,
        latitude: Double?,
        longitude: Double?,
    ) -> Unit,
) {
    var houseCode by remember(editing) { mutableStateOf(editing?.houseCode.orEmpty()) }
    var address by remember(editing) { mutableStateOf(editing?.addressDetail.orEmpty()) }
    var occupancyStatus by remember(editing) { mutableStateOf(editing?.occupancyStatus ?: "occupied") }
    var latText by remember(editing) {
        mutableStateOf(editing?.latitude?.let { String.format(Locale.US, "%.6f", it) }.orEmpty())
    }
    var lngText by remember(editing) {
        mutableStateOf(editing?.longitude?.let { String.format(Locale.US, "%.6f", it) }.orEmpty())
    }

    // Primary resident (creation only)
    var residentName by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var nik by remember { mutableStateOf("") }
    var noKk by remember { mutableStateOf("") }
    var birthPlace by remember { mutableStateOf("") }
    var birthDate by remember { mutableStateOf("") }
    var gender by remember { mutableStateOf("Laki-laki") }
    var occupation by remember { mutableStateOf("") }
    var residencyStatus by remember { mutableStateOf("tetap") }

    Column(modifier = Modifier.fillMaxSize()) {
        RukuninSubScreenTopBar(
            title = if (editing == null) "Tambah Rumah & KK" else "Edit Rumah ${editing.houseCode}",
            onBackClick = onBack,
        )
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            errorMessage?.let {
                RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
                    Text(it, color = RukuninColors.EmergencyRedDark)
                }
            }

            RukuninCard {
                Text("Informasi Rumah", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                RukuninTextField(value = houseCode, onValueChange = { houseCode = it }, label = "Nomor Blok / Rumah *", placeholder = "Misal: B-05")
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = address, onValueChange = { address = it }, label = "Alamat Lengkap (Opsional)", singleLine = false)
                Spacer(Modifier.height(10.dp))
                Text("Status Hunian", style = MaterialTheme.typography.labelLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("occupied" to "Berpenghuni", "vacant" to "Kosong").forEach { (wire, lbl) ->
                        FilterChip(
                            selected = occupancyStatus == wire,
                            onClick = { occupancyStatus = wire },
                            label = { Text(lbl) },
                        )
                    }
                }
            }

            RukuninCard {
                Text("Titik Lokasi Rumah (Opsional)", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(6.dp))
                Text(
                    text = "Isi koordinat GPS agar rumah muncul pada Peta Rumah Warga.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RukuninColors.MutedSlate,
                )
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    RukuninTextField(
                        value = latText,
                        onValueChange = { latText = it },
                        label = "Latitude",
                        placeholder = "-6.200000",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f),
                    )
                    RukuninTextField(
                        value = lngText,
                        onValueChange = { lngText = it },
                        label = "Longitude",
                        placeholder = "106.816666",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f),
                    )
                }
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    RukuninSecondaryButton(
                        text = if (isLocating) "Mengambil GPS..." else "Ambil GPS Saat Ini",
                        enabled = !isLocating && !isSubmitting,
                        onClick = {
                            onRequestGps { lat, lng ->
                                latText = String.format(Locale.US, "%.6f", lat)
                                lngText = String.format(Locale.US, "%.6f", lng)
                            }
                        },
                        modifier = Modifier.weight(1f),
                    )
                    if (latText.isNotBlank() || lngText.isNotBlank()) {
                        RukuninSecondaryButton(
                            text = "Hapus Pin",
                            onClick = {
                                latText = ""
                                lngText = ""
                            },
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }

            if (editing == null) {
                RukuninCard {
                    Text("Kepala Keluarga (Opsional)", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(10.dp))
                    RukuninTextField(value = residentName, onValueChange = { residentName = it }, label = "Nama Lengkap")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(
                        value = nik,
                        onValueChange = { if (it.length <= 16) nik = it.filter(Char::isDigit) },
                        label = "NIK (16 Digit)",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    )
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(
                        value = noKk,
                        onValueChange = { if (it.length <= 16) noKk = it.filter(Char::isDigit) },
                        label = "Nomor KK (16 Digit)",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    )
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = birthPlace, onValueChange = { birthPlace = it }, label = "Tempat Lahir")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = birthDate, onValueChange = { birthDate = it }, label = "Tanggal Lahir (YYYY-MM-DD)", placeholder = "1985-08-17")
                    Spacer(Modifier.height(8.dp))
                    Text("Jenis Kelamin", style = MaterialTheme.typography.labelLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("Laki-laki", "Perempuan").forEach { g ->
                            FilterChip(selected = gender == g, onClick = { gender = g }, label = { Text(g) })
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(value = occupation, onValueChange = { occupation = it }, label = "Pekerjaan")
                    Spacer(Modifier.height(8.dp))
                    RukuninTextField(
                        value = phone,
                        onValueChange = { phone = it },
                        label = "Nomor WhatsApp / HP",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    )
                    Spacer(Modifier.height(8.dp))
                    Text("Status Kependudukan", style = MaterialTheme.typography.labelLarge)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        listOf("tetap" to "Tetap", "kontrak" to "Kontrak", "kos" to "Kos", "sementara" to "Sementara").forEach { (w, l) ->
                            FilterChip(selected = residencyStatus == w, onClick = { residencyStatus = w }, label = { Text(l) })
                        }
                    }
                }
            }

            RukuninPrimaryButton(
                text = if (editing == null) "Simpan Data Rumah" else "Simpan Perubahan",
                isLoading = isSubmitting,
                onClick = {
                    val parsedLat = latText.trim().replace(',', '.').toDoubleOrNull()
                    val parsedLng = lngText.trim().replace(',', '.').toDoubleOrNull()
                    val finalLat = if (parsedLat != null && parsedLng != null) parsedLat else null
                    val finalLng = if (parsedLat != null && parsedLng != null) parsedLng else null
                    if (editing == null) {
                        onSaveCreate(
                            houseCode,
                            address,
                            occupancyStatus,
                            finalLat,
                            finalLng,
                            residentName,
                            phone,
                            nik,
                            noKk,
                            birthPlace,
                            birthDate,
                            gender,
                            occupation,
                            residencyStatus,
                        )
                    } else {
                        onSaveUpdate(editing.id, houseCode, address, occupancyStatus, finalLat, finalLng)
                    }
                },
            )
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
private fun ResidentFullFormPage(
    households: List<Household>,
    initialHousehold: Household,
    editing: ResidentSummary?,
    isSubmitting: Boolean,
    errorMessage: String?,
    onBack: () -> Unit,
    onSaveCreate: (
        householdId: String,
        fullName: String,
        phone: String,
        relationship: String,
        isPrimaryPayer: Boolean,
        nik: String?,
        noKk: String?,
        birthPlace: String?,
        birthDate: String?,
        gender: String?,
        occupation: String?,
        residencyStatus: String?,
    ) -> Unit,
    onSaveUpdate: (
        residentId: String,
        fullName: String,
        phone: String,
        relationship: String,
        status: String,
        isPrimaryPayer: Boolean,
        nik: String?,
        noKk: String?,
        birthPlace: String?,
        birthDate: String?,
        gender: String?,
        occupation: String?,
        residencyStatus: String?,
    ) -> Unit,
) {
    var selectedHouseId by remember(initialHousehold) { mutableStateOf(initialHousehold.id) }
    val selectedHouse = households.firstOrNull { it.id == selectedHouseId } ?: initialHousehold
    var fullName by remember(editing) { mutableStateOf(editing?.fullName.orEmpty()) }
    var relationship by remember(editing) { mutableStateOf(editing?.relationship ?: "Anggota Keluarga") }
    var phone by remember(editing) { mutableStateOf(editing?.phone.orEmpty()) }
    var nik by remember(editing) { mutableStateOf(editing?.nik.orEmpty()) }
    var noKk by remember(editing) { mutableStateOf(editing?.noKk.orEmpty()) }
    var birthPlace by remember(editing) { mutableStateOf(editing?.birthPlace.orEmpty()) }
    var birthDate by remember(editing) { mutableStateOf(editing?.birthDate.orEmpty()) }
    var gender by remember(editing) { mutableStateOf(editing?.gender ?: "Laki-laki") }
    var occupation by remember(editing) { mutableStateOf(editing?.occupation.orEmpty()) }
    var residencyStatus by remember(editing) { mutableStateOf(editing?.residencyStatus ?: "tetap") }
    var isPrimaryPayer by remember(editing) { mutableStateOf(editing?.isPrimaryPayer ?: false) }
    var status by remember(editing) { mutableStateOf(editing?.status ?: "active") }

    Column(modifier = Modifier.fillMaxSize()) {
        RukuninSubScreenTopBar(
            title = if (editing == null) "Tambah Warga — ${selectedHouse.houseCode}" else "Edit Warga — ${selectedHouse.houseCode}",
            onBackClick = onBack,
        )
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            errorMessage?.let {
                RukuninCard(borderColor = RukuninColors.EmergencyRed, containerColor = RukuninColors.EmergencyTint) {
                    Text(it, color = RukuninColors.EmergencyRedDark)
                }
            }

            if (editing == null && households.size > 1) {
                RukuninCard {
                    Text("Rumah Tujuan", style = MaterialTheme.typography.labelLarge)
                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        households.forEach { hh ->
                            FilterChip(
                                selected = selectedHouseId == hh.id,
                                onClick = { selectedHouseId = hh.id },
                                label = { Text(hh.houseCode) },
                            )
                        }
                    }
                }
            }

            RukuninCard {
                Text("Identitas & Kependudukan", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(10.dp))
                RukuninTextField(value = fullName, onValueChange = { fullName = it }, label = "Nama Lengkap *")
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = relationship, onValueChange = { relationship = it }, label = "Hubungan Keluarga", placeholder = "Kepala Keluarga / Istri / Anak")
                Spacer(Modifier.height(8.dp))
                RukuninTextField(
                    value = nik,
                    onValueChange = { if (it.length <= 16) nik = it.filter(Char::isDigit) },
                    label = "NIK (16 Digit)",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                )
                Spacer(Modifier.height(8.dp))
                RukuninTextField(
                    value = noKk,
                    onValueChange = { if (it.length <= 16) noKk = it.filter(Char::isDigit) },
                    label = "Nomor KK (16 Digit)",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                )
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = birthPlace, onValueChange = { birthPlace = it }, label = "Tempat Lahir")
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = birthDate, onValueChange = { birthDate = it }, label = "Tanggal Lahir (YYYY-MM-DD)", placeholder = "1990-05-12")
                Spacer(Modifier.height(8.dp))
                Text("Jenis Kelamin", style = MaterialTheme.typography.labelLarge)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("Laki-laki", "Perempuan").forEach { g ->
                        FilterChip(selected = gender == g, onClick = { gender = g }, label = { Text(g) })
                    }
                }
                Spacer(Modifier.height(8.dp))
                RukuninTextField(value = occupation, onValueChange = { occupation = it }, label = "Pekerjaan")
                Spacer(Modifier.height(8.dp))
                RukuninTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = "Nomor WhatsApp / HP",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                )
                Spacer(Modifier.height(8.dp))
                Text("Status Kependudukan", style = MaterialTheme.typography.labelLarge)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    listOf("tetap" to "Tetap", "kontrak" to "Kontrak", "kos" to "Kos", "sementara" to "Sementara").forEach { (w, l) ->
                        FilterChip(selected = residencyStatus == w, onClick = { residencyStatus = w }, label = { Text(l) })
                    }
                }
                Spacer(Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { isPrimaryPayer = !isPrimaryPayer }) {
                    Checkbox(checked = isPrimaryPayer, onCheckedChange = { isPrimaryPayer = it })
                    Text("Penanggung Jawab Utama Tagihan", style = MaterialTheme.typography.bodyMedium)
                }
                if (editing != null) {
                    Spacer(Modifier.height(8.dp))
                    Text("Status Keanggotaan", style = MaterialTheme.typography.labelLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("active" to "Aktif", "inactive" to "Nonaktif").forEach { (w, l) ->
                            FilterChip(selected = status == w, onClick = { status = w }, label = { Text(l) })
                        }
                    }
                }
            }

            RukuninPrimaryButton(
                text = if (editing == null) "Simpan Data Warga" else "Simpan Perubahan",
                isLoading = isSubmitting,
                onClick = {
                    if (editing == null) {
                        onSaveCreate(selectedHouse.id, fullName, phone, relationship, isPrimaryPayer, nik, noKk, birthPlace, birthDate, gender, occupation, residencyStatus)
                    } else {
                        onSaveUpdate(editing.id, fullName, phone, relationship, status, isPrimaryPayer, nik, noKk, birthPlace, birthDate, gender, occupation, residencyStatus)
                    }
                },
            )
            Spacer(Modifier.height(24.dp))
        }
    }
}
