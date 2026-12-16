package id.rukunin.android.feature.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.FinancialSummary
import id.rukunin.android.domain.model.LedgerEntry
import id.rukunin.android.domain.model.PaymentStatus
import id.rukunin.android.domain.model.ResidentPortalData
import id.rukunin.android.domain.model.UserRole
import id.rukunin.android.domain.repository.FinanceRepository
import id.rukunin.android.domain.repository.PaymentRepository
import id.rukunin.android.domain.repository.ResidentRepository
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class DashboardUiState(
    val isLoading: Boolean = true,
    val errorMessage: String? = null,
    val residentPortal: ResidentPortalData? = null,
    val staffSummary: FinancialSummary? = null,
    val recentLedger: List<LedgerEntry> = emptyList(),
    val pendingVerificationCount: Int = 0,
    val householdCount: Int = 0,
)

@HiltViewModel
class DashboardViewModel @Inject constructor(
    private val residentRepository: ResidentRepository,
    private val financeRepository: FinanceRepository,
    private val paymentRepository: PaymentRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow(DashboardUiState())
    val uiState: StateFlow<DashboardUiState> = _uiState.asStateFlow()

    fun load(role: UserRole) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            if (role == UserRole.RESIDENT) {
                when (val res = residentRepository.getResidentPortal()) {
                    is AppResult.Success -> _uiState.update {
                        it.copy(
                            isLoading = false,
                            residentPortal = res.data,
                            staffSummary = null,
                            recentLedger = emptyList(),
                        )
                    }
                    is AppResult.Failure -> _uiState.update {
                        it.copy(isLoading = false, errorMessage = res.error.message)
                    }
                }
            } else {
                val summaryDef = async { financeRepository.getSummary() }
                val paymentsDef = async { paymentRepository.getPayments() }
                val householdsDef = async { residentRepository.getHouseholds() }
                val ledgerDef = async { financeRepository.getLedgerEntries() }

                val summaryRes = summaryDef.await()
                val paymentsRes = paymentsDef.await()
                val householdsRes = householdsDef.await()
                val ledgerRes = ledgerDef.await()

                when (summaryRes) {
                    is AppResult.Success -> {
                        val pendingCount = (paymentsRes as? AppResult.Success)?.data
                            ?.count { it.status == PaymentStatus.PENDING } ?: 0
                        val hhCount = (householdsRes as? AppResult.Success)?.data?.size ?: 0
                        val entries = (ledgerRes as? AppResult.Success)?.data?.take(4) ?: emptyList()
                        _uiState.update {
                            it.copy(
                                isLoading = false,
                                staffSummary = summaryRes.data,
                                recentLedger = entries,
                                pendingVerificationCount = pendingCount,
                                householdCount = hhCount,
                                residentPortal = null,
                            )
                        }
                    }
                    is AppResult.Failure -> _uiState.update {
                        it.copy(isLoading = false, errorMessage = summaryRes.error.message)
                    }
                }
            }
        }
    }
}
