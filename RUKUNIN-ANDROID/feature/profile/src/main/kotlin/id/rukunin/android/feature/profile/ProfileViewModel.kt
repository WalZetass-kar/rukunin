package id.rukunin.android.feature.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.common.QrisDynamicConverter
import id.rukunin.android.core.location.LocationTracker
import id.rukunin.android.domain.model.PaymentSettings
import id.rukunin.android.domain.model.UserRole
import id.rukunin.android.domain.repository.AuthRepository
import id.rukunin.android.domain.repository.PaymentRepository
import id.rukunin.android.domain.repository.ResidentRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ProfileUiState(
    val fullName: String = "",
    val phone: String = "",
    val qrisImageUrl: String? = null,
    val qrisLabel: String = "",
    val qrisPayload: String = "",
    val bankAccountInfo: String = "",
    val houseLatitude: Double? = null,
    val houseLongitude: Double? = null,
    val isLocatingHouse: Boolean = false,
    val isSaving: Boolean = false,
    val currentPassword: String = "",
    val newPassword: String = "",
    val confirmPassword: String = "",
    val isChangingPassword: Boolean = false,
    val message: String? = null,
    val errorMessage: String? = null,
)

@HiltViewModel
class ProfileViewModel @Inject constructor(
    private val residentRepository: ResidentRepository,
    private val paymentRepository: PaymentRepository,
    private val authRepository: AuthRepository,
    private val locationTracker: LocationTracker,
) : ViewModel() {

    private val _uiState = MutableStateFlow(ProfileUiState())
    val uiState: StateFlow<ProfileUiState> = _uiState.asStateFlow()

    fun init(
        fullName: String,
        phone: String?,
        role: UserRole,
        houseLatitude: Double? = null,
        houseLongitude: Double? = null,
    ) {
        _uiState.update {
            it.copy(
                fullName = fullName,
                phone = phone.orEmpty(),
                houseLatitude = houseLatitude,
                houseLongitude = houseLongitude,
                message = null,
                errorMessage = null,
            )
        }
        if (role == UserRole.RT_CHAIR || role == UserRole.TREASURER) {
            viewModelScope.launch {
                val res = paymentRepository.getPaymentSettings()
                if (res is AppResult.Success) {
                    applySettings(res.data)
                }
            }
        }
    }

    private fun applySettings(s: PaymentSettings) {
        _uiState.update {
            it.copy(
                qrisImageUrl = s.qrisImageUrl,
                qrisLabel = s.qrisLabel.orEmpty(),
                qrisPayload = s.qrisPayload.orEmpty(),
                bankAccountInfo = s.bankAccountInfo.orEmpty(),
            )
        }
    }

    fun updateFullName(v: String) = _uiState.update { it.copy(fullName = v, errorMessage = null, message = null) }
    fun updatePhone(v: String) = _uiState.update { it.copy(phone = v, errorMessage = null, message = null) }
    fun updateCurrentPassword(v: String) = _uiState.update { it.copy(currentPassword = v, errorMessage = null, message = null) }
    fun updateNewPassword(v: String) = _uiState.update { it.copy(newPassword = v, errorMessage = null, message = null) }
    fun updateConfirmPassword(v: String) = _uiState.update { it.copy(confirmPassword = v, errorMessage = null, message = null) }

    fun changePassword() {
        val s = _uiState.value
        if (s.currentPassword.isBlank() || s.newPassword.isBlank()) {
            _uiState.update { it.copy(errorMessage = "Kata sandi lama dan kata sandi baru wajib diisi.") }
            return
        }
        if (s.newPassword.length < 6) {
            _uiState.update { it.copy(errorMessage = "Kata sandi baru minimal 6 karakter.") }
            return
        }
        if (s.newPassword != s.confirmPassword) {
            _uiState.update { it.copy(errorMessage = "Konfirmasi kata sandi baru tidak cocok.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isChangingPassword = true, errorMessage = null, message = null) }
            when (val res = authRepository.changePassword(s.currentPassword, s.newPassword)) {
                is AppResult.Success -> _uiState.update {
                    it.copy(
                        isChangingPassword = false,
                        currentPassword = "",
                        newPassword = "",
                        confirmPassword = "",
                        message = res.data,
                    )
                }
                is AppResult.Failure -> _uiState.update {
                    it.copy(isChangingPassword = false, errorMessage = res.error.message)
                }
            }
        }
    }
    fun updateQrisImage(dataUrl: String) = _uiState.update { it.copy(qrisImageUrl = dataUrl, errorMessage = null) }
    fun updateQrisFromDecodedUpload(dataUrl: String, decoded: QrisDynamicConverter.NormalizedQris?) {
        _uiState.update { cur ->
            if (decoded != null) {
                cur.copy(
                    qrisImageUrl = dataUrl,
                    qrisPayload = decoded.payload,
                    qrisLabel = cur.qrisLabel.ifBlank { decoded.info.merchantName.orEmpty() },
                    errorMessage = null,
                    message = "QRIS Dinamis aktif otomatis! Merchant: ${decoded.info.merchantName ?: "Valid"}. Klik Simpan.",
                )
            } else {
                cur.copy(
                    qrisImageUrl = dataUrl,
                    errorMessage = null,
                    message = "Gambar QRIS terunggah sebagai statis. Untuk nominal otomatis (dinamis), unggah gambar lebih tajam atau tempel payload QRIS.",
                )
            }
        }
    }
    fun updateQrisLabel(v: String) = _uiState.update { it.copy(qrisLabel = v, errorMessage = null) }
    fun updateQrisPayload(v: String) = _uiState.update { it.copy(qrisPayload = v, errorMessage = null) }
    fun updateBankInfo(v: String) = _uiState.update { it.copy(bankAccountInfo = v, errorMessage = null) }

    fun saveProfile(onDone: () -> Unit) {
        val s = _uiState.value
        if (s.fullName.trim().length < 2) {
            _uiState.update { it.copy(errorMessage = "Nama lengkap minimal 2 karakter.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isSaving = true, errorMessage = null, message = null) }
            when (val res = residentRepository.updateOwnProfile(s.fullName.trim(), s.phone.trim().ifEmpty { null })) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSaving = false, message = "Profil diperbarui.") }
                    onDone()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSaving = false, errorMessage = res.error.message) }
            }
        }
    }

    fun savePaymentSettings() {
        val s = _uiState.value
        val rawPayload = s.qrisPayload.trim()
        val normalizedPayload = if (rawPayload.isNotEmpty()) {
            QrisDynamicConverter.normalizeStatic(rawPayload)?.payload ?: run {
                _uiState.update {
                    it.copy(errorMessage = "Kode payload QRIS tidak valid. Periksa kembali atau kosongkan untuk mode statis.")
                }
                return
            }
        } else {
            null
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isSaving = true, errorMessage = null, message = null) }
            when (
                val res = paymentRepository.updatePaymentSettings(
                    qrisImageUrl = s.qrisImageUrl,
                    qrisLabel = s.qrisLabel.trim().ifEmpty { null },
                    bankAccountInfo = s.bankAccountInfo.trim().ifEmpty { null },
                    qrisPayload = normalizedPayload,
                )
            ) {
                is AppResult.Success -> {
                    applySettings(res.data)
                    val msg = if (!res.data.qrisPayload.isNullOrBlank()) {
                        "Pengaturan QRIS Dinamis & rekening RT berhasil disimpan!"
                    } else {
                        "Pengaturan QRIS & rekening RT disimpan."
                    }
                    _uiState.update { it.copy(isSaving = false, message = msg) }
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSaving = false, errorMessage = res.error.message) }
            }
        }
    }

    fun captureCurrentHouseLocation() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLocatingHouse = true, errorMessage = null, message = null) }
            val snap = locationTracker.captureOneShot(timeoutMs = 8_000L)
            if (snap.latitude != null && snap.longitude != null) {
                _uiState.update {
                    it.copy(
                        isLocatingHouse = false,
                        houseLatitude = snap.latitude,
                        houseLongitude = snap.longitude,
                        message = "Koordinat GPS terambil. Tekan Simpan Lokasi Rumah untuk menyimpan.",
                    )
                }
            } else {
                _uiState.update {
                    it.copy(
                        isLocatingHouse = false,
                        errorMessage = "Gagal mengambil koordinat GPS. Pastikan GPS & izin lokasi aktif.",
                    )
                }
            }
        }
    }

    fun clearHouseLocationDraft() {
        _uiState.update { it.copy(houseLatitude = null, houseLongitude = null, errorMessage = null, message = null) }
    }

    fun saveHouseLocation(onDone: () -> Unit) {
        val s = _uiState.value
        viewModelScope.launch {
            _uiState.update { it.copy(isSaving = true, errorMessage = null, message = null) }
            when (val res = residentRepository.updateOwnHouseLocation(s.houseLatitude, s.houseLongitude)) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isSaving = false,
                            message = if (s.houseLatitude != null) "Titik lokasi rumah berhasil disimpan." else "Pin lokasi rumah dihapus.",
                        )
                    }
                    onDone()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSaving = false, errorMessage = res.error.message) }
            }
        }
    }
}
