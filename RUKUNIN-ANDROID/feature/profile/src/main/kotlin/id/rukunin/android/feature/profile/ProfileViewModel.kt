package id.rukunin.android.feature.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.PaymentSettings
import id.rukunin.android.domain.model.UserRole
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
    val bankAccountInfo: String = "",
    val isSaving: Boolean = false,
    val message: String? = null,
    val errorMessage: String? = null,
)

@HiltViewModel
class ProfileViewModel @Inject constructor(
    private val residentRepository: ResidentRepository,
    private val paymentRepository: PaymentRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow(ProfileUiState())
    val uiState: StateFlow<ProfileUiState> = _uiState.asStateFlow()

    fun init(fullName: String, phone: String?, role: UserRole) {
        _uiState.update {
            it.copy(
                fullName = fullName,
                phone = phone.orEmpty(),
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
                bankAccountInfo = s.bankAccountInfo.orEmpty(),
            )
        }
    }

    fun updateFullName(v: String) = _uiState.update { it.copy(fullName = v, errorMessage = null, message = null) }
    fun updatePhone(v: String) = _uiState.update { it.copy(phone = v, errorMessage = null, message = null) }
    fun updateQrisImage(dataUrl: String) = _uiState.update { it.copy(qrisImageUrl = dataUrl, errorMessage = null) }
    fun updateQrisLabel(v: String) = _uiState.update { it.copy(qrisLabel = v, errorMessage = null) }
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
        viewModelScope.launch {
            _uiState.update { it.copy(isSaving = true, errorMessage = null, message = null) }
            when (
                val res = paymentRepository.updatePaymentSettings(
                    qrisImageUrl = s.qrisImageUrl,
                    qrisLabel = s.qrisLabel.trim().ifEmpty { null },
                    bankAccountInfo = s.bankAccountInfo.trim().ifEmpty { null },
                )
            ) {
                is AppResult.Success -> {
                    applySettings(res.data)
                    _uiState.update { it.copy(isSaving = false, message = "Pengaturan QRIS & rekening RT disimpan.") }
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSaving = false, errorMessage = res.error.message) }
            }
        }
    }
}
