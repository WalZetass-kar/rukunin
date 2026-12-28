package id.rukunin.android.feature.residents

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.location.LocationTracker
import id.rukunin.android.domain.model.Household
import id.rukunin.android.domain.repository.ResidentRepository
import id.rukunin.android.domain.usecase.CreateHouseholdWithResidentUseCase
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ResidentsUiState(
    val isLoading: Boolean = true,
    val isSubmitting: Boolean = false,
    val isLocating: Boolean = false,
    val query: String = "",
    val households: List<Household> = emptyList(),
    val errorMessage: String? = null,
    val successMessage: String? = null,
)

@HiltViewModel
class ResidentsViewModel @Inject constructor(
    private val residentRepository: ResidentRepository,
    private val createHouseholdUseCase: CreateHouseholdWithResidentUseCase,
    private val locationTracker: LocationTracker,
) : ViewModel() {

    private val _uiState = MutableStateFlow(ResidentsUiState())
    val uiState: StateFlow<ResidentsUiState> = _uiState.asStateFlow()

    fun load() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = residentRepository.getHouseholds()) {
                is AppResult.Success -> _uiState.update { it.copy(isLoading = false, households = res.data) }
                is AppResult.Failure -> _uiState.update { it.copy(isLoading = false, errorMessage = res.error.message) }
            }
        }
    }

    fun updateSearch(q: String) {
        _uiState.update { it.copy(query = q) }
    }

    fun createHousehold(
        houseCode: String,
        address: String,
        occupancyStatus: String = "occupied",
        latitude: Double? = null,
        longitude: Double? = null,
        residentName: String,
        phone: String,
        nik: String? = null,
        noKk: String? = null,
        birthPlace: String? = null,
        birthDate: String? = null,
        gender: String? = null,
        occupation: String? = null,
        residencyStatus: String? = "tetap",
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = createHouseholdUseCase(
                    houseCode = houseCode,
                    addressDetail = address,
                    occupancyStatus = occupancyStatus,
                    latitude = latitude,
                    longitude = longitude,
                    primaryName = residentName,
                    primaryPhone = phone,
                    primaryNik = nik,
                    primaryNoKk = noKk,
                    primaryBirthPlace = birthPlace,
                    primaryBirthDate = birthDate,
                    primaryGender = gender,
                    primaryOccupation = occupation,
                    primaryResidencyStatus = residencyStatus,
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Rumah tangga $houseCode berhasil ditambahkan.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun updateHousehold(
        householdId: String,
        houseCode: String,
        address: String,
        occupancyStatus: String,
        latitude: Double? = null,
        longitude: Double? = null,
    ) {
        viewModelScope.launch {
            if (houseCode.trim().isEmpty()) {
                _uiState.update { it.copy(errorMessage = "Nomor rumah/blok wajib diisi.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = residentRepository.updateHousehold(
                    householdId = householdId,
                    houseCode = houseCode.trim(),
                    addressDetail = address.trim().takeIf { it.isNotEmpty() },
                    occupancyStatus = occupancyStatus,
                    latitude = latitude,
                    longitude = longitude,
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Data rumah $houseCode berhasil diperbarui.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun updateHouseholdLocation(
        householdId: String,
        latitude: Double?,
        longitude: Double?,
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = residentRepository.updateHouseholdLocation(householdId, latitude, longitude)) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isSubmitting = false,
                            successMessage = if (latitude != null && longitude != null) {
                                "Titik koordinat rumah berhasil disimpan."
                            } else {
                                "Pin lokasi rumah berhasil dihapus."
                            },
                        )
                    }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun captureCurrentLocation(onCaptured: (Double, Double) -> Unit) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLocating = true, errorMessage = null) }
            val snap = locationTracker.captureOneShot(timeoutMs = 8_000L)
            if (snap.latitude != null && snap.longitude != null) {
                _uiState.update { it.copy(isLocating = false) }
                onCaptured(snap.latitude!!, snap.longitude!!)
            } else {
                _uiState.update {
                    it.copy(
                        isLocating = false,
                        errorMessage = "Gagal mengambil koordinat GPS. Pastikan izin lokasi & GPS aktif.",
                    )
                }
            }
        }
    }

    fun deleteHousehold(householdId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = residentRepository.deleteHousehold(householdId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Data rumah berhasil dihapus.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun addResident(
        householdId: String,
        fullName: String,
        phone: String,
        relationship: String,
        isPrimaryPayer: Boolean = false,
        nik: String? = null,
        noKk: String? = null,
        birthPlace: String? = null,
        birthDate: String? = null,
        gender: String? = null,
        occupation: String? = null,
        residencyStatus: String? = "tetap",
    ) {
        viewModelScope.launch {
            if (fullName.trim().length < 2) {
                _uiState.update { it.copy(errorMessage = "Nama warga minimal 2 karakter.") }
                return@launch
            }
            val cleanNik = nik?.replace(Regex("[\\s-]"), "")?.trim()?.takeIf { it.isNotEmpty() }
            val cleanNoKk = noKk?.replace(Regex("[\\s-]"), "")?.trim()?.takeIf { it.isNotEmpty() }
            if (cleanNik != null && !Regex("^\\d{16}$").matches(cleanNik)) {
                _uiState.update { it.copy(errorMessage = "NIK harus 16 digit angka.") }
                return@launch
            }
            if (cleanNoKk != null && !Regex("^\\d{16}$").matches(cleanNoKk)) {
                _uiState.update { it.copy(errorMessage = "Nomor KK harus 16 digit angka.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = residentRepository.addResident(
                    householdId = householdId,
                    fullName = fullName.trim(),
                    phone = phone.trim().takeIf { it.isNotEmpty() },
                    relationship = relationship.trim().ifEmpty { "Anggota Keluarga" },
                    isPrimaryPayer = isPrimaryPayer,
                    nik = cleanNik,
                    noKk = cleanNoKk,
                    birthPlace = birthPlace?.trim()?.takeIf { it.isNotEmpty() },
                    birthDate = birthDate?.trim()?.takeIf { it.isNotEmpty() },
                    gender = gender?.trim()?.takeIf { it.isNotEmpty() },
                    occupation = occupation?.trim()?.takeIf { it.isNotEmpty() },
                    residencyStatus = residencyStatus?.trim()?.takeIf { it.isNotEmpty() } ?: "tetap",
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Warga berhasil ditambahkan.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun updateResident(
        residentId: String,
        fullName: String,
        phone: String,
        relationship: String,
        status: String,
        isPrimaryPayer: Boolean,
        nik: String? = null,
        noKk: String? = null,
        birthPlace: String? = null,
        birthDate: String? = null,
        gender: String? = null,
        occupation: String? = null,
        residencyStatus: String? = "tetap",
    ) {
        viewModelScope.launch {
            if (fullName.trim().length < 2) {
                _uiState.update { it.copy(errorMessage = "Nama warga minimal 2 karakter.") }
                return@launch
            }
            val cleanNik = nik?.replace(Regex("[\\s-]"), "")?.trim()?.takeIf { it.isNotEmpty() }
            val cleanNoKk = noKk?.replace(Regex("[\\s-]"), "")?.trim()?.takeIf { it.isNotEmpty() }
            if (cleanNik != null && !Regex("^\\d{16}$").matches(cleanNik)) {
                _uiState.update { it.copy(errorMessage = "NIK harus 16 digit angka.") }
                return@launch
            }
            if (cleanNoKk != null && !Regex("^\\d{16}$").matches(cleanNoKk)) {
                _uiState.update { it.copy(errorMessage = "Nomor KK harus 16 digit angka.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = residentRepository.updateResident(
                    residentId = residentId,
                    fullName = fullName.trim(),
                    phone = phone.trim().takeIf { it.isNotEmpty() },
                    relationship = relationship.trim().ifEmpty { "Anggota Keluarga" },
                    status = status,
                    isPrimaryPayer = isPrimaryPayer,
                    nik = cleanNik,
                    noKk = cleanNoKk,
                    birthPlace = birthPlace?.trim()?.takeIf { it.isNotEmpty() },
                    birthDate = birthDate?.trim()?.takeIf { it.isNotEmpty() },
                    gender = gender?.trim()?.takeIf { it.isNotEmpty() },
                    occupation = occupation?.trim()?.takeIf { it.isNotEmpty() },
                    residencyStatus = residencyStatus?.trim()?.takeIf { it.isNotEmpty() },
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Data warga berhasil diperbarui.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun deleteResident(residentId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = residentRepository.deleteResident(residentId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Data warga berhasil dihapus.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }
}
