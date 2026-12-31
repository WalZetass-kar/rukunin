package id.rukunin.android.data.payment

import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.common.map
import id.rukunin.android.core.database.dao.CoreCacheDao
import id.rukunin.android.core.database.entity.CachedPayment
import id.rukunin.android.core.network.ApiCallExecutor
import id.rukunin.android.core.network.api.RukuninCoreApi
import id.rukunin.android.core.network.dto.PaymentAllocationInputDto
import id.rukunin.android.core.network.dto.PaymentDto
import id.rukunin.android.core.network.dto.PaymentSettingsDto
import id.rukunin.android.core.network.dto.ReasonRequestDto
import id.rukunin.android.core.network.dto.RecordStaffPaymentRequestDto
import id.rukunin.android.core.network.dto.SubmitResidentPaymentRequestDto
import id.rukunin.android.core.security.SessionVault
import id.rukunin.android.domain.model.Payment
import id.rukunin.android.domain.model.PaymentAllocation
import id.rukunin.android.domain.model.PaymentSettings
import id.rukunin.android.domain.model.PaymentStatus
import id.rukunin.android.domain.repository.PaymentRepository
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class PaymentRepositoryImpl @Inject constructor(
    private val coreApi: RukuninCoreApi,
    private val executor: ApiCallExecutor,
    private val cacheDao: CoreCacheDao,
    private val sessionVault: SessionVault,
) : PaymentRepository {

    override suspend fun getPayments(): AppResult<List<Payment>> {
        val tenantId = sessionVault.readActiveTenantIdBlocking()
        return when (val res = executor.execute { coreApi.getPayments() }) {
            is AppResult.Success -> {
                val items = res.data.payments.map { it.toDomain() }
                if (!tenantId.isNullOrBlank()) {
                    val now = System.currentTimeMillis()
                    cacheDao.replacePayments(tenantId, items.map { it.toEntity(tenantId, now) })
                }
                AppResult.Success(items)
            }
            is AppResult.Failure -> {
                if (res.error is AppError.NetworkUnavailable && !tenantId.isNullOrBlank()) {
                    val cached = cacheDao.getPayments(tenantId).map { it.toDomain() }
                    if (cached.isNotEmpty()) return AppResult.Success(cached)
                }
                res
            }
        }
    }

    override suspend fun submitResidentPayment(
        idempotencyKey: String,
        amount: String,
        channel: String,
        referenceNumber: String?,
        proofLabel: String?,
        proofDataUrl: String?,
        note: String?,
        allocations: List<PaymentAllocation>,
    ): AppResult<Payment> = executor.execute {
        coreApi.submitResidentPayment(
            idempotencyKey = idempotencyKey,
            body = SubmitResidentPaymentRequestDto(
                amount = amount,
                channel = channel,
                referenceNumber = referenceNumber,
                proofLabel = proofLabel,
                proofDataUrl = proofDataUrl,
                note = note,
                allocations = allocations.map { PaymentAllocationInputDto(it.invoiceId, it.amount) },
            ),
        )
    }.map { it.payment.toDomain() }

    override suspend fun recordStaffPayment(
        idempotencyKey: String,
        householdId: String,
        amount: String,
        channel: String,
        referenceNumber: String?,
        proofLabel: String?,
        proofDataUrl: String?,
        note: String?,
        allocations: List<PaymentAllocation>,
    ): AppResult<Payment> = executor.execute {
        coreApi.recordStaffPayment(
            idempotencyKey = idempotencyKey,
            body = RecordStaffPaymentRequestDto(
                householdId = householdId,
                amount = amount,
                channel = channel,
                referenceNumber = referenceNumber,
                proofLabel = proofLabel,
                proofDataUrl = proofDataUrl,
                note = note,
                allocations = allocations.map { PaymentAllocationInputDto(it.invoiceId, it.amount) },
            ),
        )
    }.map { it.payment.toDomain() }

    override suspend fun verifyPayment(paymentId: String): AppResult<Unit> =
        executor.execute { coreApi.verifyPayment(paymentId) }.map { }

    override suspend fun rejectPayment(paymentId: String, reason: String): AppResult<Unit> =
        executor.execute { coreApi.rejectPayment(paymentId, ReasonRequestDto(reason)) }.map { }

    override suspend fun reversePayment(paymentId: String, reason: String): AppResult<Unit> =
        executor.execute { coreApi.reversePayment(paymentId, ReasonRequestDto(reason)) }.map { }

    override suspend fun getPaymentSettings(): AppResult<PaymentSettings> =
        executor.execute { coreApi.getPaymentSettings() }.map { it.paymentSettings.toDomain() }

    override suspend fun updatePaymentSettings(
        qrisImageUrl: String?,
        qrisLabel: String?,
        bankAccountInfo: String?,
        qrisPayload: String?,
    ): AppResult<PaymentSettings> = executor.execute {
        coreApi.updatePaymentSettings(
            PaymentSettingsDto(
                qrisImageUrl = qrisImageUrl,
                qrisLabel = qrisLabel,
                qrisPayload = qrisPayload,
                bankAccountInfo = bankAccountInfo,
            ),
        )
    }.map { it.paymentSettings.toDomain() }
}

private fun PaymentDto.toDomain() = Payment(
    id = id,
    householdId = householdId,
    houseCode = houseCode,
    amount = amount,
    channel = channel,
    referenceNumber = referenceNumber,
    proofLabel = proofLabel,
    proofDataUrl = proofDataUrl,
    status = PaymentStatus.fromWire(status),
    paidAt = paidAt,
    rejectionReason = rejectionReason,
    reversalReason = reversalReason,
    note = note,
    allocations = allocations.map {
        PaymentAllocation(it.invoiceId, it.amount, it.feeName, it.periodLabel)
    },
)

private fun Payment.toEntity(tenantId: String, syncedAt: Long) = CachedPayment(
    id = id,
    tenantId = tenantId,
    householdId = householdId,
    houseCode = houseCode,
    amount = amount,
    channel = channel,
    referenceNumber = referenceNumber,
    proofLabel = proofLabel,
    status = status.wire,
    paidAt = paidAt,
    rejectionReason = rejectionReason,
    reversalReason = reversalReason,
    note = note,
    syncedAtEpochMs = syncedAt,
)

private fun CachedPayment.toDomain() = Payment(
    id = id,
    householdId = householdId,
    houseCode = houseCode,
    amount = amount,
    channel = channel,
    referenceNumber = referenceNumber,
    proofLabel = proofLabel,
    proofDataUrl = null, // Tidak menyimpan Base64 gambar besar di SQLCipher Room
    status = PaymentStatus.fromWire(status),
    paidAt = paidAt,
    rejectionReason = rejectionReason,
    reversalReason = reversalReason,
    note = note,
    allocations = emptyList(),
)

private fun PaymentSettingsDto.toDomain() = PaymentSettings(
    qrisImageUrl = qrisImageUrl,
    qrisLabel = qrisLabel,
    bankAccountInfo = bankAccountInfo,
    qrisPayload = qrisPayload,
)
