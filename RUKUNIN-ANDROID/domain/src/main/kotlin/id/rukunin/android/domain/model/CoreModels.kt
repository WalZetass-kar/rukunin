package id.rukunin.android.domain.model

data class CashAccount(
    val id: String,
    val name: String,
    val accountType: String,
    val openingBalance: String,
    val totalIncome: String,
    val totalExpense: String,
    val currentBalance: String,
    val isActive: Boolean,
)

data class FeeType(
    val id: String,
    val name: String,
    val amount: String,
    val frequency: String,
    val dueDay: Int,
    val isActive: Boolean,
    val cashAccountId: String,
    val cashAccountName: String?,
)

enum class InvoiceStatus(val wire: String, val labelId: String) {
    UNPAID("unpaid", "Belum Lunas"),
    PARTIALLY_PAID("partially_paid", "Dibayar Sebagian"),
    PAID("paid", "Lunas"),
    OVERDUE("overdue", "Terlambat"),
    CANCELLED("cancelled", "Dibatalkan");

    companion object {
        fun fromWire(raw: String): InvoiceStatus =
            entries.firstOrNull { it.wire == raw.lowercase() } ?: UNPAID
    }
}

data class Invoice(
    val id: String,
    val householdId: String,
    val houseCode: String,
    val feeTypeId: String,
    val feeName: String,
    val periodLabel: String,
    val periodStart: String,
    val periodEnd: String,
    val dueDate: String,
    val amount: String,
    val paidAmount: String,
    val status: InvoiceStatus,
    val cancelReason: String?,
    val primaryResidentName: String? = null,
    val primaryPhone: String? = null,
)

enum class PaymentStatus(val wire: String, val labelId: String) {
    PENDING("pending", "Menunggu Verifikasi"),
    VERIFIED("verified", "Terverifikasi"),
    REJECTED("rejected", "Ditolak"),
    REVERSED("reversed", "Dikoreksi");

    companion object {
        fun fromWire(raw: String): PaymentStatus =
            entries.firstOrNull { it.wire == raw.lowercase() } ?: PENDING
    }
}

data class PaymentAllocation(
    val invoiceId: String,
    val amount: String,
    val feeName: String,
    val periodLabel: String,
)

data class Payment(
    val id: String,
    val householdId: String,
    val houseCode: String,
    val amount: String,
    val channel: String,
    val referenceNumber: String?,
    val proofLabel: String?,
    val proofDataUrl: String?,
    val status: PaymentStatus,
    val paidAt: String,
    val rejectionReason: String?,
    val reversalReason: String?,
    val note: String?,
    val allocations: List<PaymentAllocation>,
)

data class PaymentSettings(
    val qrisImageUrl: String?,
    val qrisLabel: String?,
    val bankAccountInfo: String?,
    val qrisPayload: String? = null,
)

data class ResidentSummary(
    val id: String,
    val householdId: String,
    val fullName: String,
    val nik: String? = null,
    val noKk: String? = null,
    val birthPlace: String? = null,
    val birthDate: String? = null,
    val gender: String? = null,
    val occupation: String? = null,
    val residencyStatus: String? = "tetap",
    val phone: String?,
    val relationship: String?,
    val isPrimaryPayer: Boolean,
    val status: String,
)

data class Household(
    val id: String,
    val tenantId: String = "",
    val houseCode: String,
    val addressDetail: String?,
    val occupancyStatus: String,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val residents: List<ResidentSummary>,
    val outstandingAmount: String,
)

data class Expense(
    val id: String,
    val cashAccountId: String?,
    val cashAccountName: String?,
    val fundingSourceLabel: String? = null,
    val category: String,
    val description: String,
    val amount: String,
    val expenseDate: String,
    val proofLabel: String?,
    val status: String,
    val rejectionReason: String?,
    val voidReason: String?,
)

data class LedgerEntry(
    val id: String,
    val cashAccountId: String,
    val cashAccountName: String,
    val entryType: String,
    val amount: String,
    val direction: Int,
    val sourceType: String,
    val description: String,
    val postedAt: String,
)

data class InvoiceStats(
    val totalBilled: String,
    val totalCollected: String,
    val totalOutstanding: String,
    val paidCount: Int,
    val partialCount: Int,
    val unpaidCount: Int,
    val overdueCount: Int,
    val totalCount: Int,
)

data class MonthlyCashflowPoint(
    val month: String,
    val pemasukan: Long,
    val pengeluaran: Long,
)

data class FinancialSummary(
    val totalBalance: String,
    val totalIncome: String,
    val totalExpense: String,
    val cashAccounts: List<CashAccount>,
    val invoiceStats: InvoiceStats,
    val monthlyCashflow: List<MonthlyCashflowPoint>,
)

data class Announcement(
    val id: String,
    val title: String,
    val body: String,
    val category: String,
    val visibility: String,
    val publishedAt: String,
)

data class CommunityNews(
    val id: String,
    val title: String,
    val slug: String,
    val category: String,
    val summary: String,
    val content: String,
    val coverImageUrl: String?,
    val galleryImageUrls: List<String> = emptyList(),
    val location: String?,
    val eventDate: String?,
    val publishedAt: String?,
    val authorName: String?,
    val isPublished: Boolean = true,
)

data class ResidentPortalData(
    val residentName: String?,
    val houseCode: String?,
    val addressDetail: String?,
    val householdMembers: List<ResidentSummary>,
    val invoices: List<Invoice>,
    val payments: List<Payment>,
    val announcements: List<Announcement>,
    val feeTypes: List<FeeType> = emptyList(),
    val allowPartialPayments: Boolean = true,
    val paymentSettings: PaymentSettings,
    val totalBalance: String,
    val totalIncome: String,
    val totalExpense: String,
    val cashAccounts: List<CashAccount>,
)

data class InvitationSummary(
    val id: String,
    val inviteCode: String,
    val purpose: String,
    val assignedRole: String,
    val maxUses: Int,
    val usedCount: Int,
    val expiresAt: String,
    val revokedAt: String?,
)

data class JoinRequestSummary(
    val id: String,
    val fullName: String,
    val phone: String?,
    val requestedHouseCode: String?,
    val requestedAddressDetail: String?,
    val latitude: Double?,
    val longitude: Double?,
    val note: String?,
    val status: String,
    val rejectionReason: String?,
    val createdAt: String,
)
