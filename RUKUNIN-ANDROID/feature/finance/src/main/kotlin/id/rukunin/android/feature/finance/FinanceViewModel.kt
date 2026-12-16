package id.rukunin.android.feature.finance

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.common.MoneyFormatter
import id.rukunin.android.domain.model.CashAccount
import id.rukunin.android.domain.model.Expense
import id.rukunin.android.domain.model.LedgerEntry
import id.rukunin.android.domain.repository.FinanceRepository
import id.rukunin.android.domain.usecase.CreateExpenseUseCase
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class FinanceUiState(
    val isLoading: Boolean = true,
    val isSubmitting: Boolean = false,
    val cashAccounts: List<CashAccount> = emptyList(),
    val expenses: List<Expense> = emptyList(),
    val ledgerEntries: List<LedgerEntry> = emptyList(),
    val errorMessage: String? = null,
    val successMessage: String? = null,
)

@HiltViewModel
class FinanceViewModel @Inject constructor(
    private val financeRepository: FinanceRepository,
    private val createExpenseUseCase: CreateExpenseUseCase,
) : ViewModel() {

    private val _uiState = MutableStateFlow(FinanceUiState())
    val uiState: StateFlow<FinanceUiState> = _uiState.asStateFlow()

    fun load() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            val accountsDef = async { financeRepository.getCashAccounts() }
            val expensesDef = async { financeRepository.getExpenses() }
            val ledgerDef = async { financeRepository.getLedgerEntries() }

            val accRes = accountsDef.await()
            val expRes = expensesDef.await()
            val ledRes = ledgerDef.await()

            if (accRes is AppResult.Failure) {
                _uiState.update { it.copy(isLoading = false, errorMessage = accRes.error.message) }
                return@launch
            }

            _uiState.update {
                it.copy(
                    isLoading = false,
                    cashAccounts = (accRes as AppResult.Success).data,
                    expenses = (expRes as? AppResult.Success)?.data ?: emptyList(),
                    ledgerEntries = (ledRes as? AppResult.Success)?.data ?: emptyList(),
                )
            }
        }
    }

    fun createCashAccount(name: String, accountType: String, openingBalanceRaw: String) {
        viewModelScope.launch {
            if (name.trim().length < 2) {
                _uiState.update { it.copy(errorMessage = "Nama akun kas minimal 2 huruf.") }
                return@launch
            }
            val openSen = MoneyFormatter.toSen(openingBalanceRaw.ifBlank { "0" })
            if (openSen < 0L) {
                _uiState.update { it.copy(errorMessage = "Saldo awal tidak boleh negatif.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = financeRepository.createCashAccount(
                    name = name.trim(),
                    accountType = accountType,
                    openingBalance = MoneyFormatter.fromSenToDecimalString(openSen),
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Akun kas $name berhasil dibuat.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun updateCashAccount(cashAccountId: String, name: String, accountType: String) {
        viewModelScope.launch {
            if (name.trim().length < 2) {
                _uiState.update { it.copy(errorMessage = "Nama akun kas minimal 2 huruf.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = financeRepository.updateCashAccount(cashAccountId, name.trim(), accountType)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Akun kas berhasil diperbarui.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun deleteCashAccount(cashAccountId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = financeRepository.deleteCashAccount(cashAccountId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Akun kas berhasil dihapus.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun createExpense(
        cashAccountId: String?,
        fundingSourceLabel: String?,
        category: String,
        description: String,
        amount: String,
        expenseDate: String,
        proofLabel: String?,
    ) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = createExpenseUseCase(
                    cashAccountId = cashAccountId,
                    fundingSourceLabel = fundingSourceLabel,
                    category = category,
                    description = description,
                    amountDecimal = amount,
                    expenseDate = expenseDate,
                    proofLabel = proofLabel,
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Pengeluaran berhasil dicatat.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun updateExpense(
        expenseId: String,
        category: String,
        description: String,
        amountRaw: String,
        expenseDate: String,
        proofLabel: String?,
        fundingSourceLabel: String?,
    ) {
        viewModelScope.launch {
            val sen = MoneyFormatter.toSen(amountRaw)
            if (sen <= 0L || category.trim().isEmpty() || description.trim().length < 3) {
                _uiState.update { it.copy(errorMessage = "Kategori, deskripsi, dan nominal > 0 wajib diisi.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = financeRepository.updateExpense(
                    expenseId = expenseId,
                    category = category.trim(),
                    description = description.trim(),
                    amount = MoneyFormatter.fromSenToDecimalString(sen),
                    expenseDate = expenseDate.trim(),
                    proofLabel = proofLabel?.trim()?.takeIf { it.isNotEmpty() },
                    fundingSourceLabel = fundingSourceLabel?.trim()?.takeIf { it.isNotEmpty() },
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Catatan pengeluaran diperbarui.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun deleteExpense(expenseId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = financeRepository.deleteExpense(expenseId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Catatan pengeluaran dihapus.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun approveExpense(id: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = financeRepository.approveExpense(id)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Pengeluaran disetujui & diposting ke buku kas.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun recordManualIncome(cashAccountId: String, amountRaw: String, description: String) {
        viewModelScope.launch {
            val sen = MoneyFormatter.toSen(amountRaw)
            if (sen <= 0L || description.trim().length < 3) {
                _uiState.update { it.copy(errorMessage = "Nominal harus > 0 dan keterangan minimal 3 huruf.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = financeRepository.recordManualIncome(
                    cashAccountId = cashAccountId,
                    amount = MoneyFormatter.fromSenToDecimalString(sen),
                    description = description.trim(),
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Pemasukan manual berhasil masuk buku kas.") }
                    load()
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }
}
