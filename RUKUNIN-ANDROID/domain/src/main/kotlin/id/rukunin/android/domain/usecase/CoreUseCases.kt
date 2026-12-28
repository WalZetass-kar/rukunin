package id.rukunin.android.domain.usecase

import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.common.MoneyFormatter
import id.rukunin.android.domain.model.Payment
import id.rukunin.android.domain.model.PaymentAllocation
import id.rukunin.android.domain.repository.AnnouncementRepository
import id.rukunin.android.domain.repository.BillingRepository
import id.rukunin.android.domain.repository.FinanceRepository
import id.rukunin.android.domain.repository.PaymentRepository
import id.rukunin.android.domain.repository.ResidentRepository
import java.util.UUID
import javax.inject.Inject

class SubmitResidentPaymentUseCase @Inject constructor(
    private val paymentRepository: PaymentRepository,
) {
    suspend operator fun invoke(
        amountDecimal: String,
        channel: String,
        referenceNumber: String?,
        proofLabel: String?,
        proofDataUrl: String?,
        note: String?,
        allocations: List<PaymentAllocation>,
        idempotencyKey: String = UUID.randomUUID().toString(),
    ): AppResult<Payment> {
        val totalSen = MoneyFormatter.toSen(amountDecimal)
        if (totalSen <= 0L) {
            return AppResult.Failure(AppError.Validation("Nominal pembayaran harus lebih dari Rp 0."))
        }
        if (allocations.isEmpty()) {
            return AppResult.Failure(AppError.Validation("Pilih minimal satu tagihan yang akan dibayar."))
        }
        val allocSumSen = allocations.sumOf { MoneyFormatter.toSen(it.amount) }
        if (allocSumSen != totalSen) {
            return AppResult.Failure(
                AppError.Validation("Total alokasi tagihan harus sama persis dengan nominal pembayaran."),
            )
        }
        val cleanRef = referenceNumber?.trim()?.takeIf { it.isNotEmpty() }
        val cleanLabel = proofLabel?.trim()?.takeIf { it.isNotEmpty() }
        val cleanProof = proofDataUrl?.trim()?.takeIf { it.isNotEmpty() }
        if ((channel == "qris_manual" || channel == "bank_transfer") &&
            cleanProof == null &&
            cleanLabel == null &&
            cleanRef == null
        ) {
            return AppResult.Failure(
                AppError.Validation("Lampirkan bukti pembayaran QRIS/transfer atau nomor referensi transaksi."),
            )
        }

        return paymentRepository.submitResidentPayment(
            idempotencyKey = idempotencyKey,
            amount = MoneyFormatter.fromSenToDecimalString(totalSen),
            channel = channel,
            referenceNumber = cleanRef,
            proofLabel = cleanLabel,
            proofDataUrl = cleanProof,
            note = note?.trim()?.takeIf { it.isNotEmpty() },
            allocations = allocations,
        )
    }
}

class RecordStaffPaymentUseCase @Inject constructor(
    private val paymentRepository: PaymentRepository,
) {
    suspend operator fun invoke(
        householdId: String,
        amountDecimal: String,
        channel: String,
        referenceNumber: String?,
        note: String?,
        allocations: List<PaymentAllocation>,
        idempotencyKey: String = UUID.randomUUID().toString(),
    ): AppResult<Payment> {
        val totalSen = MoneyFormatter.toSen(amountDecimal)
        if (totalSen <= 0L) {
            return AppResult.Failure(AppError.Validation("Nominal pembayaran harus lebih dari Rp 0."))
        }
        if (allocations.isEmpty()) {
            return AppResult.Failure(AppError.Validation("Pilih minimal satu tagihan rumah tangga."))
        }
        val allocSumSen = allocations.sumOf { MoneyFormatter.toSen(it.amount) }
        if (allocSumSen != totalSen) {
            return AppResult.Failure(AppError.Validation("Jumlah alokasi tidak sesuai total pembayaran."))
        }
        return paymentRepository.recordStaffPayment(
            idempotencyKey = idempotencyKey,
            householdId = householdId,
            amount = MoneyFormatter.fromSenToDecimalString(totalSen),
            channel = channel,
            referenceNumber = referenceNumber?.trim()?.takeIf { it.isNotEmpty() },
            proofLabel = null,
            proofDataUrl = null,
            note = note?.trim()?.takeIf { it.isNotEmpty() },
            allocations = allocations,
        )
    }
}

class CreateExpenseUseCase @Inject constructor(
    private val financeRepository: FinanceRepository,
) {
    suspend operator fun invoke(
        cashAccountId: String?,
        fundingSourceLabel: String? = null,
        category: String,
        description: String,
        amountDecimal: String,
        expenseDate: String,
        proofLabel: String?,
    ): AppResult<Unit> {
        val sen = MoneyFormatter.toSen(amountDecimal)
        val cleanAccId = cashAccountId?.trim()?.takeIf { it.isNotEmpty() }
        val cleanSource = fundingSourceLabel?.trim()?.takeIf { it.isNotEmpty() }
        if (cleanAccId == null && (cleanSource == null || cleanSource.length < 2)) {
            return AppResult.Failure(AppError.Validation("Pilih akun kas atau isi nama sumber dana non-kas."))
        }
        if (category.trim().isEmpty() || description.trim().length < 3) {
            return AppResult.Failure(AppError.Validation("Kategori dan deskripsi pengeluaran wajib diisi."))
        }
        if (sen <= 0L) {
            return AppResult.Failure(AppError.Validation("Nominal pengeluaran harus > Rp 0."))
        }
        return financeRepository.createExpense(
            cashAccountId = cleanAccId,
            fundingSourceLabel = cleanSource,
            category = category.trim(),
            description = description.trim(),
            amount = MoneyFormatter.fromSenToDecimalString(sen),
            expenseDate = expenseDate.trim(),
            proofLabel = proofLabel?.trim()?.takeIf { it.isNotEmpty() },
        )
    }
}

class CreateHouseholdWithResidentUseCase @Inject constructor(
    private val residentRepository: ResidentRepository,
) {
    suspend operator fun invoke(
        houseCode: String,
        addressDetail: String?,
        occupancyStatus: String,
        latitude: Double? = null,
        longitude: Double? = null,
        primaryName: String?,
        primaryPhone: String?,
        primaryNik: String? = null,
        primaryNoKk: String? = null,
        primaryBirthPlace: String? = null,
        primaryBirthDate: String? = null,
        primaryGender: String? = null,
        primaryOccupation: String? = null,
        primaryResidencyStatus: String? = null,
    ): AppResult<Unit> {
        if (houseCode.trim().isEmpty()) {
            return AppResult.Failure(AppError.Validation("Nomor rumah/blok wajib diisi."))
        }
        val cleanNik = primaryNik?.replace(Regex("[\\s-]"), "")?.trim()?.takeIf { it.isNotEmpty() }
        val cleanNoKk = primaryNoKk?.replace(Regex("[\\s-]"), "")?.trim()?.takeIf { it.isNotEmpty() }
        if (cleanNik != null && !Regex("^\\d{16}$").matches(cleanNik)) {
            return AppResult.Failure(AppError.Validation("NIK harus 16 digit angka."))
        }
        if (cleanNoKk != null && !Regex("^\\d{16}$").matches(cleanNoKk)) {
            return AppResult.Failure(AppError.Validation("Nomor KK harus 16 digit angka."))
        }
        return residentRepository.createHousehold(
            houseCode = houseCode.trim(),
            addressDetail = addressDetail?.trim()?.takeIf { it.isNotEmpty() },
            occupancyStatus = occupancyStatus,
            latitude = latitude,
            longitude = longitude,
            primaryResidentName = primaryName?.trim()?.takeIf { it.isNotEmpty() },
            primaryResidentPhone = primaryPhone?.trim()?.takeIf { it.isNotEmpty() },
            primaryResidentNik = cleanNik,
            primaryResidentNoKk = cleanNoKk,
            primaryResidentBirthPlace = primaryBirthPlace?.trim()?.takeIf { it.isNotEmpty() },
            primaryResidentBirthDate = primaryBirthDate?.trim()?.takeIf { it.isNotEmpty() },
            primaryResidentGender = primaryGender?.trim()?.takeIf { it.isNotEmpty() },
            primaryResidentOccupation = primaryOccupation?.trim()?.takeIf { it.isNotEmpty() },
            primaryResidentResidencyStatus = primaryResidencyStatus?.trim()?.takeIf { it.isNotEmpty() },
        )
    }
}

class GeneratePeriodInvoicesUseCase @Inject constructor(
    private val billingRepository: BillingRepository,
) {
    suspend operator fun invoke(
        feeTypeId: String,
        periodLabel: String,
        periodStart: String,
        periodEnd: String,
        dueDate: String,
    ): AppResult<Pair<Int, Int>> {
        if (feeTypeId.isBlank() || periodLabel.trim().isEmpty()) {
            return AppResult.Failure(AppError.Validation("Jenis iuran dan label periode wajib diisi."))
        }
        return billingRepository.generateInvoices(
            feeTypeId = feeTypeId,
            periodLabel = periodLabel.trim(),
            periodStart = periodStart.trim(),
            periodEnd = periodEnd.trim(),
            dueDate = dueDate.trim(),
        )
    }
}

class PublishAnnouncementUseCase @Inject constructor(
    private val announcementRepository: AnnouncementRepository,
) {
    suspend operator fun invoke(title: String, body: String, category: String): AppResult<Unit> {
        if (title.trim().length < 3 || body.trim().length < 5) {
            return AppResult.Failure(AppError.Validation("Judul dan isi pengumuman wajib diisi lengkap."))
        }
        return announcementRepository.createAnnouncement(
            title = title.trim(),
            body = body.trim(),
            category = category.trim().ifEmpty { "Umum" },
            visibility = "residents",
        )
    }
}
