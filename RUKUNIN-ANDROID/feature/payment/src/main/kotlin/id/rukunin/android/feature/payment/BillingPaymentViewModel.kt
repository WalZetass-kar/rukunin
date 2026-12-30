package id.rukunin.android.feature.payment

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.common.MoneyFormatter
import id.rukunin.android.domain.model.FeeType
import id.rukunin.android.domain.model.Invoice
import id.rukunin.android.domain.model.Payment
import id.rukunin.android.domain.model.PaymentAllocation
import id.rukunin.android.domain.model.PaymentSettings
import id.rukunin.android.domain.model.UserRole
import id.rukunin.android.domain.repository.BillingRepository
import id.rukunin.android.domain.repository.PaymentRepository
import id.rukunin.android.domain.repository.ResidentRepository
import id.rukunin.android.domain.usecase.GeneratePeriodInvoicesUseCase
import id.rukunin.android.domain.usecase.SubmitResidentPaymentUseCase
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class BillingPaymentUiState(
    val isLoading: Boolean = true,
    val isSubmitting: Boolean = false,
    val invoices: List<Invoice> = emptyList(),
    val payments: List<Payment> = emptyList(),
    val feeTypes: List<FeeType> = emptyList(),
    val allowPartialPayments: Boolean = true,
    val paymentSettings: PaymentSettings = PaymentSettings(null, null, null),
    val selectedInvoiceIds: Set<String> = emptySet(),
    val selectedChannel: String = "qris_manual",
    val referenceNumber: String = "",
    val note: String = "",
    val proofDataUrl: String? = null,
    val proofLabel: String? = null,
    val errorMessage: String? = null,
    val successMessage: String? = null,
)

@HiltViewModel
class BillingPaymentViewModel @Inject constructor(
    private val residentRepository: ResidentRepository,
    private val billingRepository: BillingRepository,
    private val paymentRepository: PaymentRepository,
    private val submitResidentPaymentUseCase: SubmitResidentPaymentUseCase,
    private val generatePeriodInvoicesUseCase: GeneratePeriodInvoicesUseCase,
) : ViewModel() {

    private val _uiState = MutableStateFlow(BillingPaymentUiState())
    val uiState: StateFlow<BillingPaymentUiState> = _uiState.asStateFlow()

    fun load(role: UserRole) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            if (role == UserRole.RESIDENT) {
                when (val res = residentRepository.getResidentPortal()) {
                    is AppResult.Success -> {
                        val openIds = res.data.invoices
                            .filter { it.status.wire != "paid" && it.status.wire != "cancelled" }
                            .map { it.id }
                            .toSet()
                        _uiState.update {
                            it.copy(
                                isLoading = false,
                                invoices = res.data.invoices,
                                payments = res.data.payments,
                                feeTypes = res.data.feeTypes,
                                allowPartialPayments = res.data.allowPartialPayments,
                                paymentSettings = res.data.paymentSettings,
                                selectedInvoiceIds = if (it.selectedInvoiceIds.isEmpty()) openIds else it.selectedInvoiceIds,
                            )
                        }
                    }
                    is AppResult.Failure -> _uiState.update {
                        it.copy(isLoading = false, errorMessage = res.error.message)
                    }
                }
            } else {
                val invDef = async { billingRepository.getInvoices() }
                val payDef = async { paymentRepository.getPayments() }
                val feeDef = async { billingRepository.getFeeTypes() }
                val setDef = async { paymentRepository.getPaymentSettings() }

                val inv = invDef.await()
                val pay = payDef.await()
                val fee = feeDef.await()
                val set = setDef.await()

                if (inv is AppResult.Failure) {
                    _uiState.update { it.copy(isLoading = false, errorMessage = inv.error.message) }
                    return@launch
                }

                _uiState.update {
                    it.copy(
                        isLoading = false,
                        invoices = (inv as AppResult.Success).data,
                        payments = (pay as? AppResult.Success)?.data ?: emptyList(),
                        feeTypes = (fee as? AppResult.Success)?.data ?: emptyList(),
                        paymentSettings = (set as? AppResult.Success)?.data ?: PaymentSettings(null, null, null),
                    )
                }
            }
        }
    }

    fun toggleInvoice(id: String) {
        _uiState.update { state ->
            val next = if (id in state.selectedInvoiceIds) state.selectedInvoiceIds - id else state.selectedInvoiceIds + id
            state.copy(selectedInvoiceIds = next, errorMessage = null)
        }
    }

    fun selectChannel(channel: String) = _uiState.update { it.copy(selectedChannel = channel, errorMessage = null) }
    fun updateReference(v: String) = _uiState.update { it.copy(referenceNumber = v, errorMessage = null) }
    fun updateNote(v: String) = _uiState.update { it.copy(note = v, errorMessage = null) }
    fun attachProof(dataUrl: String, label: String) =
        _uiState.update { it.copy(proofDataUrl = dataUrl, proofLabel = label, errorMessage = null) }

    fun submitResidentPayment(role: UserRole) {
        val current = _uiState.value
        val selected = current.invoices.filter { it.id in current.selectedInvoiceIds }
        val allocations = selected.map { inv ->
            val remSen = maxOf(0L, MoneyFormatter.toSen(inv.amount) - MoneyFormatter.toSen(inv.paidAmount))
            PaymentAllocation(
                invoiceId = inv.id,
                amount = MoneyFormatter.fromSenToDecimalString(remSen),
                feeName = inv.feeName,
                periodLabel = inv.periodLabel,
            )
        }
        val totalSen = allocations.sumOf { MoneyFormatter.toSen(it.amount) }
        val totalDecimal = MoneyFormatter.fromSenToDecimalString(totalSen)

        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (
                val res = submitResidentPaymentUseCase(
                    amountDecimal = totalDecimal,
                    channel = current.selectedChannel,
                    referenceNumber = current.referenceNumber,
                    proofLabel = current.proofLabel,
                    proofDataUrl = current.proofDataUrl,
                    note = current.note,
                    allocations = allocations,
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isSubmitting = false,
                            selectedInvoiceIds = emptySet(),
                            referenceNumber = "",
                            note = "",
                            proofDataUrl = null,
                            proofLabel = null,
                            successMessage = "Bukti pembayaran ${MoneyFormatter.formatIdr(res.data.amount)} terkirim. Status: Menunggu Verifikasi Bendahara.",
                        )
                    }
                    load(role)
                }
                is AppResult.Failure -> _uiState.update {
                    it.copy(isSubmitting = false, errorMessage = res.error.message)
                }
            }
        }
    }

    fun verifyPayment(paymentId: String, role: UserRole) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = paymentRepository.verifyPayment(paymentId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Pembayaran berhasil diverifikasi masuk buku kas.") }
                    load(role)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun rejectPayment(paymentId: String, reason: String, role: UserRole) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = paymentRepository.rejectPayment(paymentId, reason)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Pembayaran ditolak.") }
                    load(role)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun generateInvoices(feeTypeId: String, periodLabel: String, periodStart: String, periodEnd: String, dueDate: String, role: UserRole) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = generatePeriodInvoicesUseCase(feeTypeId, periodLabel, periodStart, periodEnd, dueDate)) {
                is AppResult.Success -> {
                    val (created, skipped) = res.data
                    _uiState.update {
                        it.copy(isSubmitting = false, successMessage = "Terbit $created tagihan baru ($skipped dilewati).")
                    }
                    load(role)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun updateInvoice(invoiceId: String, amountRaw: String, dueDate: String, role: UserRole) {
        viewModelScope.launch {
            val sen = MoneyFormatter.toSen(amountRaw)
            if (sen <= 0L || dueDate.trim().length < 8) {
                _uiState.update { it.copy(errorMessage = "Nominal dan tanggal jatuh tempo wajib valid.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = billingRepository.updateInvoice(invoiceId, MoneyFormatter.fromSenToDecimalString(sen), dueDate.trim())) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Tagihan berhasil diperbarui.") }
                    load(role)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun cancelInvoice(invoiceId: String, reason: String, role: UserRole) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = billingRepository.cancelInvoice(invoiceId, reason.trim().ifEmpty { "Dibatalkan pengurus" })) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Tagihan dibatalkan.") }
                    load(role)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun deleteInvoice(invoiceId: String, role: UserRole) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, errorMessage = null, successMessage = null) }
            when (val res = billingRepository.deleteInvoice(invoiceId)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, successMessage = "Tagihan dihapus.") }
                    load(role)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, errorMessage = res.error.message) }
            }
        }
    }

    fun showFeedbackError(msg: String) {
        _uiState.update { it.copy(errorMessage = msg) }
    }
}
