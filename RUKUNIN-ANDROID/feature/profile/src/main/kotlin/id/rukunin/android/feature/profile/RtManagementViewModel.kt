package id.rukunin.android.feature.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.CashAccount
import id.rukunin.android.domain.model.FeeType
import id.rukunin.android.domain.model.InvitationSummary
import id.rukunin.android.domain.model.JoinRequestSummary
import id.rukunin.android.domain.repository.BillingRepository
import id.rukunin.android.domain.repository.FinanceRepository
import id.rukunin.android.domain.repository.ResidentRepository
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class RtManagementUiState(
    val isLoading: Boolean = true,
    val isSubmitting: Boolean = false,
    val joinRequests: List<JoinRequestSummary> = emptyList(),
    val invitations: List<InvitationSummary> = emptyList(),
    val feeTypes: List<FeeType> = emptyList(),
    val cashAccounts: List<CashAccount> = emptyList(),
    val errorMessage: String? = null,
    val successMessage: String? = null,
)

@HiltViewModel
class RtManagementViewModel @Inject constructor(
    private val residentRepository: ResidentRepository,
    private val billingRepository: BillingRepository,
    private val financeRepository: FinanceRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow(RtManagementUiState())
    val uiState: StateFlow<RtManagementUiState> = _uiState.asStateFlow()

    fun load() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            val jrDeferred = async { residentRepository.getJoinRequests() }
            val invDeferred = async { residentRepository.getInvitations() }
            val feesDeferred = async { billingRepository.getFeeTypes() }
            val accDeferred = async { financeRepository.getCashAccounts() }

            val jrRes = jrDeferred.await()
            val invRes = invDeferred.await()
            val feesRes = feesDeferred.await()
            val accRes = accDeferred.await()

            val firstErr = (jrRes as? AppResult.Failure)?.error?.message
                ?: (invRes as? AppResult.Failure)?.error?.message
                ?: (feesRes as? AppResult.Failure)?.error?.message

            _uiState.update { cur ->
                cur.copy(
                    isLoading = false,
                    joinRequests = (jrRes as? AppResult.Success)?.data ?: cur.joinRequests,
                    invitations = (invRes as? AppResult.Success)?.data ?: cur.invitations,
                    feeTypes = (feesRes as? AppResult.Success)?.data ?: cur.feeTypes,
                    cashAccounts = (accRes as? AppResult.Success)?.data ?: cur.cashAccounts,
                    errorMessage = firstErr,
                )
            }
        }
    }

    fun approveJoinRequest(id: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = residentRepository.approveJoinRequest(id, createHouseholdFromRequest = true)) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(isSubmitting = false, successMessage = "Permintaan bergabung disetujui & akun warga diaktifkan.")
                    }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun rejectJoinRequest(id: String, reason: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = residentRepository.rejectJoinRequest(id, reason)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Permintaan bergabung ditolak.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun createInvitation(purpose: String = "resident_join", assignedRole: String = "resident") {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = residentRepository.createInvitation(purpose = purpose, assignedRole = assignedRole)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Kode undangan baru berhasil diterbitkan.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun revokeInvitation(id: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = residentRepository.revokeInvitation(id)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Kode undangan dicabut.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun createFeeType(cashAccountId: String, name: String, amount: String, dueDay: Int) {
        val cleanName = name.trim()
        val cleanAmount = amount.filter(Char::isDigit)
        if (cashAccountId.isBlank() || cleanName.isEmpty() || (cleanAmount.toLongOrNull() ?: 0L) <= 0L) {
            _uiState.update { it.copy(errorMessage = "Akun kas, nama iuran, dan nominal > 0 wajib diisi.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = billingRepository.createFeeType(
                    cashAccountId = cashAccountId,
                    name = cleanName,
                    amount = cleanAmount,
                    frequency = "monthly",
                    dueDay = dueDay.coerceIn(1, 28),
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Jenis iuran $cleanName berhasil ditambahkan.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun toggleFeeTypeActive(feeType: FeeType) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = billingRepository.setFeeTypeActive(feeType.id, !feeType.isActive)) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isSubmitting = false,
                            successMessage = if (!feeType.isActive) "Iuran ${feeType.name} diaktifkan." else "Iuran ${feeType.name} dinonaktifkan.",
                        )
                    }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }
}
