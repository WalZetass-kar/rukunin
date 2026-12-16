package id.rukunin.android.domain.usecase

import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.Payment
import id.rukunin.android.domain.model.PaymentAllocation
import id.rukunin.android.domain.model.PaymentStatus
import id.rukunin.android.domain.repository.PaymentRepository
import io.mockk.coEvery
import io.mockk.coVerify
import io.mockk.mockk
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertTrue
import org.junit.Test

class SubmitResidentPaymentUseCaseTest {
    private val paymentRepo: PaymentRepository = mockk()
    private val useCase = SubmitResidentPaymentUseCase(paymentRepo)

    @Test
    fun `rejects payment when allocation sum does not equal total amount`() = runTest {
        val result = useCase(
            amountDecimal = "100000.00",
            channel = "qris_manual",
            referenceNumber = "QRIS-123",
            proofLabel = null,
            proofDataUrl = null,
            note = null,
            allocations = listOf(PaymentAllocation("inv-1", "50000.00", "Kebersihan", "Des 2026")),
        )
        assertTrue(result is AppResult.Failure && result.error is AppError.Validation)
        coVerify(exactly = 0) {
            paymentRepo.submitResidentPayment(any(), any(), any(), any(), any(), any(), any(), any())
        }
    }

    @Test
    fun `rejects qris_manual when proof and reference are both missing`() = runTest {
        val result = useCase(
            amountDecimal = "50000.00",
            channel = "qris_manual",
            referenceNumber = null,
            proofLabel = null,
            proofDataUrl = null,
            note = null,
            allocations = listOf(PaymentAllocation("inv-1", "50000.00", "Kebersihan", "Des 2026")),
        )
        assertTrue(result is AppResult.Failure && result.error is AppError.Validation)
    }

    @Test
    fun `forwards valid resident QRIS payment with idempotency key`() = runTest {
        val pendingPayment = Payment(
            id = "p1",
            householdId = "h1",
            houseCode = "B-02",
            amount = "50000.00",
            channel = "qris_manual",
            referenceNumber = "QRIS-88",
            proofLabel = null,
            proofDataUrl = null,
            status = PaymentStatus.PENDING,
            paidAt = "2026-12-12T00:00:00Z",
            rejectionReason = null,
            reversalReason = null,
            note = null,
            allocations = emptyList(),
        )
        coEvery {
            paymentRepo.submitResidentPayment("idem-1", "50000.00", "qris_manual", "QRIS-88", null, null, null, any())
        } returns AppResult.Success(pendingPayment)

        val result = useCase(
            amountDecimal = "50000.00",
            channel = "qris_manual",
            referenceNumber = "QRIS-88",
            proofLabel = null,
            proofDataUrl = null,
            note = null,
            allocations = listOf(PaymentAllocation("inv-1", "50000.00", "Kebersihan", "Des 2026")),
            idempotencyKey = "idem-1",
        )
        assertTrue(result is AppResult.Success)
    }
}
