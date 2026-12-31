package id.rukunin.android.core.network.dto

import kotlinx.serialization.Serializable

@Serializable
data class CashAccountDto(
    val id: String,
    val name: String,
    val accountType: String,
    val openingBalance: String = "0.00",
    val totalIncome: String = "0.00",
    val totalExpense: String = "0.00",
    val currentBalance: String = "0.00",
    val isActive: Boolean = true,
)

@Serializable
data class CreateCashAccountRequestDto(
    val name: String,
    val accountType: String = "general",
    val openingBalance: String = "0",
)

@Serializable
data class UpdateCashAccountRequestDto(
    val name: String,
    val accountType: String = "general",
)

@Serializable
data class CashAccountsResponseDto(
    val cashAccounts: List<CashAccountDto> = emptyList(),
)

@Serializable
data class FeeTypeDto(
    val id: String,
    val name: String,
    val amount: String,
    val frequency: String = "monthly",
    val dueDay: Int = 10,
    val isActive: Boolean = true,
    val cashAccountId: String = "",
    val cashAccountName: String? = null,
)

@Serializable
data class FeeTypesResponseDto(
    val feeTypes: List<FeeTypeDto> = emptyList(),
)

@Serializable
data class CreateFeeTypeRequestDto(
    val cashAccountId: String,
    val name: String,
    val amount: String,
    val frequency: String = "monthly",
    val dueDay: Int = 10,
)

@Serializable
data class UpdateFeeTypeActiveRequestDto(
    val isActive: Boolean,
)

@Serializable
data class InvoiceDto(
    val id: String,
    val householdId: String,
    val houseCode: String = "",
    val feeTypeId: String = "",
    val feeNameSnapshot: String = "",
    val periodLabel: String = "",
    val periodStart: String = "",
    val periodEnd: String = "",
    val dueDate: String = "",
    val amount: String = "0.00",
    val paidAmount: String = "0.00",
    val status: String = "unpaid",
    val cancelReason: String? = null,
    val createdAt: String = "",
    val primaryResidentName: String? = null,
    val primaryPhone: String? = null,
)

@Serializable
data class UpdateInvoiceRequestDto(
    val amount: String,
    val dueDate: String,
)

@Serializable
data class InvoicesResponseDto(
    val invoices: List<InvoiceDto> = emptyList(),
)

@Serializable
data class GenerateInvoicesRequestDto(
    val feeTypeId: String,
    val periodLabel: String,
    val periodStart: String,
    val periodEnd: String,
    val dueDate: String,
)

@Serializable
data class GenerateInvoicesResponseDto(
    val createdCount: Int = 0,
    val skippedCount: Int = 0,
)

@Serializable
data class ReasonRequestDto(
    val reason: String,
)

@Serializable
data class PaymentAllocationDto(
    val paymentId: String = "",
    val invoiceId: String,
    val amount: String,
    val feeName: String = "",
    val periodLabel: String = "",
)

@Serializable
data class PaymentDto(
    val id: String,
    val householdId: String,
    val houseCode: String = "",
    val amount: String = "0.00",
    val channel: String = "bank_transfer",
    val referenceNumber: String? = null,
    val proofLabel: String? = null,
    val proofDataUrl: String? = null,
    val status: String = "pending",
    val paidAt: String = "",
    val rejectionReason: String? = null,
    val reversalReason: String? = null,
    val note: String? = null,
    val allocations: List<PaymentAllocationDto> = emptyList(),
)

@Serializable
data class PaymentsResponseDto(
    val payments: List<PaymentDto> = emptyList(),
)

@Serializable
data class PaymentAllocationInputDto(
    val invoiceId: String,
    val amount: String,
)

@Serializable
data class SubmitResidentPaymentRequestDto(
    val amount: String,
    val channel: String,
    val referenceNumber: String? = null,
    val proofLabel: String? = null,
    val proofDataUrl: String? = null,
    val note: String? = null,
    val allocations: List<PaymentAllocationInputDto>,
)

@Serializable
data class RecordStaffPaymentRequestDto(
    val householdId: String,
    val amount: String,
    val channel: String,
    val referenceNumber: String? = null,
    val proofLabel: String? = null,
    val proofDataUrl: String? = null,
    val note: String? = null,
    val allocations: List<PaymentAllocationInputDto>,
)

@Serializable
data class PaymentMutationResponseDto(
    val deduplicated: Boolean = false,
    val payment: PaymentDto,
)

@Serializable
data class PaymentSettingsDto(
    val qrisImageUrl: String? = null,
    val qrisLabel: String? = null,
    val qrisPayload: String? = null,
    val bankAccountInfo: String? = null,
)

@Serializable
data class PaymentSettingsResponseDto(
    val paymentSettings: PaymentSettingsDto,
)

@Serializable
data class ResidentDto(
    val id: String,
    val householdId: String = "",
    val userId: String? = null,
    val fullName: String,
    val nik: String? = null,
    val noKk: String? = null,
    val birthPlace: String? = null,
    val birthDate: String? = null,
    val gender: String? = null,
    val occupation: String? = null,
    val residencyStatus: String? = "tetap",
    val phone: String? = null,
    val relationship: String? = null,
    val isPrimaryPayer: Boolean = false,
    val status: String = "active",
)

@Serializable
data class HouseholdDto(
    val id: String,
    val tenantId: String? = null,
    val houseCode: String,
    val addressDetail: String? = null,
    val occupancyStatus: String = "occupied",
    val latitude: Double? = null,
    val longitude: Double? = null,
    val locationUpdatedAt: String? = null,
    val residents: List<ResidentDto> = emptyList(),
    val outstandingAmount: String = "0.00",
)

@Serializable
data class HouseholdsResponseDto(
    val households: List<HouseholdDto> = emptyList(),
)

@Serializable
data class CreateHouseholdRequestDto(
    val houseCode: String,
    val addressDetail: String? = null,
    val occupancyStatus: String = "occupied",
    val latitude: Double? = null,
    val longitude: Double? = null,
    val primaryResidentName: String? = null,
    val primaryResidentPhone: String? = null,
    val primaryResidentNik: String? = null,
    val primaryResidentNoKk: String? = null,
    val primaryResidentBirthPlace: String? = null,
    val primaryResidentBirthDate: String? = null,
    val primaryResidentGender: String? = null,
    val primaryResidentOccupation: String? = null,
    val primaryResidentResidencyStatus: String? = null,
)

@Serializable
data class UpdateHouseholdRequestDto(
    val houseCode: String,
    val addressDetail: String? = null,
    val occupancyStatus: String = "occupied",
    val latitude: Double? = null,
    val longitude: Double? = null,
)

@Serializable
data class CreateResidentRequestDto(
    val householdId: String,
    val fullName: String,
    val nik: String? = null,
    val noKk: String? = null,
    val birthPlace: String? = null,
    val birthDate: String? = null,
    val gender: String? = null,
    val occupation: String? = null,
    val residencyStatus: String? = "tetap",
    val phone: String? = null,
    val relationship: String = "Anggota Keluarga",
    val isPrimaryPayer: Boolean = false,
)

@Serializable
data class UpdateResidentRequestDto(
    val fullName: String,
    val nik: String? = null,
    val noKk: String? = null,
    val birthPlace: String? = null,
    val birthDate: String? = null,
    val gender: String? = null,
    val occupation: String? = null,
    val residencyStatus: String? = null,
    val phone: String? = null,
    val relationship: String? = null,
    val status: String? = null,
    val isPrimaryPayer: Boolean = false,
)

@Serializable
data class ExpenseDto(
    val id: String,
    val cashAccountId: String? = null,
    val cashAccountName: String? = null,
    val fundingSourceLabel: String? = null,
    val category: String,
    val description: String,
    val amount: String,
    val expenseDate: String,
    val proofLabel: String? = null,
    val status: String,
    val rejectionReason: String? = null,
    val voidReason: String? = null,
    val createdAt: String = "",
)

@Serializable
data class ExpensesResponseDto(
    val expenses: List<ExpenseDto> = emptyList(),
)

@Serializable
data class CreateExpenseRequestDto(
    val cashAccountId: String? = null,
    val fundingSourceLabel: String? = null,
    val category: String,
    val description: String,
    val amount: String,
    val expenseDate: String,
    val proofLabel: String? = null,
)

@Serializable
data class UpdateExpenseRequestDto(
    val category: String,
    val description: String,
    val amount: String,
    val expenseDate: String,
    val proofLabel: String? = null,
    val fundingSourceLabel: String? = null,
)

@Serializable
data class LedgerEntryDto(
    val id: String,
    val cashAccountId: String,
    val cashAccountName: String = "",
    val entryType: String,
    val amount: String,
    val direction: Int,
    val sourceType: String,
    val description: String,
    val postedAt: String,
)

@Serializable
data class LedgerEntriesResponseDto(
    val entries: List<LedgerEntryDto> = emptyList(),
)

@Serializable
data class ManualIncomeRequestDto(
    val cashAccountId: String,
    val amount: String,
    val description: String,
)

@Serializable
data class InvoiceStatsDto(
    val totalBilled: String = "0.00",
    val totalCollected: String = "0.00",
    val totalOutstanding: String = "0.00",
    val paidCount: Int = 0,
    val partialCount: Int = 0,
    val unpaidCount: Int = 0,
    val overdueCount: Int = 0,
    val totalCount: Int = 0,
)

@Serializable
data class MonthlyCashflowDto(
    val month: String,
    val pemasukan: Long = 0L,
    val pengeluaran: Long = 0L,
)

@Serializable
data class ReportSummaryDto(
    val totalBalance: String = "0.00",
    val totalIncome: String = "0.00",
    val totalExpense: String = "0.00",
    val cashAccounts: List<CashAccountDto> = emptyList(),
    val invoiceStats: InvoiceStatsDto = InvoiceStatsDto(),
    val monthlyCashflow: List<MonthlyCashflowDto> = emptyList(),
)

@Serializable
data class AnnouncementDto(
    val id: String,
    val title: String,
    val body: String,
    val category: String = "Umum",
    val visibility: String = "residents",
    val publishedAt: String = "",
)

@Serializable
data class AnnouncementsResponseDto(
    val announcements: List<AnnouncementDto> = emptyList(),
)

@Serializable
data class CreateAnnouncementRequestDto(
    val title: String,
    val body: String,
    val category: String = "Umum",
    val visibility: String = "residents",
)

@Serializable
data class UpdateAnnouncementRequestDto(
    val title: String,
    val body: String,
    val category: String = "Umum",
    val visibility: String = "residents",
)

@Serializable
data class ResidentPortalResidentDto(
    val id: String,
    val householdId: String,
    val fullName: String,
    val phone: String? = null,
    val relationship: String? = null,
    val houseCode: String = "",
    val addressDetail: String? = null,
)

@Serializable
data class AggregateFinanceDto(
    val totalBalance: String = "0.00",
    val totalIncome: String = "0.00",
    val totalExpense: String = "0.00",
    val cashAccounts: List<CashAccountDto> = emptyList(),
)

@Serializable
data class ResidentPortalResponseDto(
    val resident: ResidentPortalResidentDto? = null,
    val householdMembers: List<ResidentDto> = emptyList(),
    val invoices: List<InvoiceDto> = emptyList(),
    val payments: List<PaymentDto> = emptyList(),
    val announcements: List<AnnouncementDto> = emptyList(),
    val feeTypes: List<FeeTypeDto> = emptyList(),
    val allowPartialPayments: Boolean = true,
    val paymentSettings: PaymentSettingsDto = PaymentSettingsDto(),
    val aggregateFinance: AggregateFinanceDto = AggregateFinanceDto(),
)

@Serializable
data class UpdateResidentProfileRequestDto(
    val fullName: String,
    val phone: String? = null,
)

@Serializable
data class UpdateHouseLocationRequestDto(
    val latitude: Double? = null,
    val longitude: Double? = null,
)

@Serializable
data class CommunityNewsDto(
    val id: String,
    val title: String,
    val slug: String = "",
    val category: String = "Kegiatan Warga",
    val summary: String = "",
    val content: String = "",
    val coverImageUrl: String? = null,
    val galleryImageUrls: List<String> = emptyList(),
    val location: String? = null,
    val eventDate: String? = null,
    val publishedAt: String? = null,
    val authorName: String? = null,
    val isPublished: Boolean = true,
)

@Serializable
data class NewsListResponseDto(
    val news: List<CommunityNewsDto> = emptyList(),
)

@Serializable
data class UpsertNewsRequestDto(
    val title: String,
    val category: String,
    val summary: String,
    val content: String,
    val coverImageUrl: String? = null,
    val galleryImageUrls: List<String> = emptyList(),
    val location: String? = null,
    val eventDate: String? = null,
    val isPublished: Boolean = true,
)

@Serializable
data class InvitationItemDto(
    val id: String,
    val inviteCode: String = "",
    val householdId: String? = null,
    val purpose: String = "resident_join",
    val assignedRole: String = "resident",
    val maxUses: Int = 100,
    val usedCount: Int = 0,
    val expiresAt: String = "",
    val revokedAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class InvitationsResponseDto(
    val invitations: List<InvitationItemDto> = emptyList(),
)

@Serializable
data class CreateInvitationRequestDto(
    val purpose: String = "resident_join",
    val assignedRole: String = "resident",
    val maxUses: Int = 100,
    val expiresInDays: Int = 14,
)

@Serializable
data class JoinRequestItemDto(
    val id: String,
    val fullName: String = "",
    val phone: String? = null,
    val requestedHouseCode: String? = null,
    val requestedAddressDetail: String? = null,
    val latitude: String? = null,
    val longitude: String? = null,
    val note: String? = null,
    val status: String = "pending",
    val rejectionReason: String? = null,
    val createdAt: String = "",
)

@Serializable
data class JoinRequestsResponseDto(
    val joinRequests: List<JoinRequestItemDto> = emptyList(),
)

@Serializable
data class ApproveJoinRequestBodyDto(
    val createHouseholdFromRequest: Boolean = true,
)

// ============================================================
// Web-Parity Community Services, Notifications, Signature & RT Logo DTOs
// ============================================================

@Serializable
data class LetterRequestDto(
    val id: String,
    val tenantName: String = "",
    val requesterUserId: String = "",
    val applicantName: String = "",
    val applicantNik: String? = null,
    val houseCode: String? = null,
    val letterType: String = "pengantar_umum",
    val letterTypeLabel: String = "Surat Pengantar RT/RW",
    val formalTitle: String = "SURAT PENGANTAR RT/RW",
    val purpose: String = "",
    val notes: String? = null,
    val status: String = "pending",
    val letterNumber: String? = null,
    val verifyCode: String? = null,
    val approvedByName: String? = null,
    val approvedSignatureUrl: String? = null,
    val approvedAt: String? = null,
    val rejectionReason: String? = null,
    val createdAt: String = "",
)

@Serializable
data class LettersResponseDto(
    val letters: List<LetterRequestDto> = emptyList(),
)

@Serializable
data class CreateLetterRequestDto(
    val letterType: String,
    val applicantName: String,
    val applicantNik: String? = null,
    val houseCode: String? = null,
    val purpose: String,
    val notes: String? = null,
)

@Serializable
data class ReviewLetterRequestDto(
    val action: String,
    val rejectionReason: String? = null,
)

@Serializable
data class ResidentReportDto(
    val id: String,
    val reporterUserId: String = "",
    val reporterName: String = "",
    val houseCode: String? = null,
    val category: String = "infrastruktur",
    val title: String = "",
    val description: String = "",
    val photoUrl: String? = null,
    val locationNote: String? = null,
    val status: String = "submitted",
    val responseNote: String? = null,
    val handledByName: String? = null,
    val resolvedAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class ResidentReportsResponseDto(
    val reports: List<ResidentReportDto> = emptyList(),
)

@Serializable
data class CreateResidentReportRequestDto(
    val category: String,
    val title: String,
    val description: String,
    val locationNote: String? = null,
    val photoUrl: String? = null,
)

@Serializable
data class UpdateResidentReportRequestDto(
    val status: String,
    val responseNote: String? = null,
)

@Serializable
data class GuestLogDto(
    val id: String,
    val reportedByUserId: String = "",
    val reportedByName: String = "",
    val houseCode: String? = null,
    val guestName: String = "",
    val guestIdNumber: String? = null,
    val guestPhone: String? = null,
    val guestCount: Int = 1,
    val visitType: String = "menginap",
    val purpose: String = "",
    val vehiclePlate: String? = null,
    val checkInAt: String = "",
    val checkedOutAt: String? = null,
    val status: String = "active",
)

@Serializable
data class GuestsResponseDto(
    val guests: List<GuestLogDto> = emptyList(),
)

@Serializable
data class CreateGuestRequestDto(
    val guestName: String,
    val guestIdNumber: String? = null,
    val guestPhone: String? = null,
    val guestCount: Int = 1,
    val visitType: String = "menginap",
    val purpose: String,
    val vehiclePlate: String? = null,
    val houseCode: String? = null,
)

@Serializable
data class PollOptionDto(
    val id: String,
    val label: String,
    val votes: Int = 0,
    val percentage: Int = 0,
)

@Serializable
data class PollMyVoteDto(
    val optionId: String,
    val voterName: String = "",
    val houseCode: String? = null,
    val votedAt: String = "",
)

@Serializable
data class CommunityPollDto(
    val id: String,
    val title: String = "",
    val description: String? = null,
    val createdByName: String = "",
    val status: String = "open",
    val closesAt: String? = null,
    val createdAt: String = "",
    val totalVotes: Int = 0,
    val options: List<PollOptionDto> = emptyList(),
    val myVote: PollMyVoteDto? = null,
)

@Serializable
data class PollsResponseDto(
    val polls: List<CommunityPollDto> = emptyList(),
    val myHouseCode: String? = null,
)

@Serializable
data class CreatePollRequestDto(
    val title: String,
    val description: String? = null,
    val options: List<String>,
)

@Serializable
data class CastVoteRequestDto(
    val optionId: String,
)

@Serializable
data class UpdatePollStatusRequestDto(
    val status: String,
)

@Serializable
data class InventoryAssetDto(
    val id: String,
    val name: String = "",
    val category: String = "umum",
    val totalQty: Int = 1,
    val availableQty: Int = 1,
    val condition: String = "baik",
    val storageLocation: String? = null,
    val notes: String? = null,
)

@Serializable
data class InventoryLoanDto(
    val id: String,
    val assetId: String = "",
    val assetName: String = "",
    val assetCategory: String = "umum",
    val borrowerUserId: String = "",
    val borrowerName: String = "",
    val houseCode: String? = null,
    val qty: Int = 1,
    val purpose: String = "",
    val neededDate: String = "",
    val dueReturnDate: String? = null,
    val status: String = "requested",
    val approvedByName: String? = null,
    val returnedAt: String? = null,
    val notes: String? = null,
)

@Serializable
data class InventoryResponseDto(
    val assets: List<InventoryAssetDto> = emptyList(),
    val loans: List<InventoryLoanDto> = emptyList(),
)

@Serializable
data class CreateAssetRequestDto(
    val name: String,
    val category: String = "umum",
    val totalQty: Int = 1,
    val condition: String = "baik",
    val storageLocation: String? = null,
    val notes: String? = null,
)

@Serializable
data class CreateLoanRequestDto(
    val assetId: String,
    val qty: Int = 1,
    val purpose: String,
    val neededDate: String,
    val dueReturnDate: String? = null,
    val houseCode: String? = null,
)

@Serializable
data class ReviewLoanRequestDto(
    val action: String,
    val returnCondition: String? = null,
)

@Serializable
data class InAppNotificationDto(
    val id: String,
    val category: String = "info",
    val title: String = "",
    val body: String = "",
    val actionPath: String? = null,
    val isRead: Boolean = false,
    val createdAt: String = "",
)

@Serializable
data class NotificationsResponseDto(
    val notifications: List<InAppNotificationDto> = emptyList(),
    val unreadCount: Int = 0,
)

@Serializable
data class SignatureResponseDto(
    val signatureUrl: String? = null,
)

@Serializable
data class SaveSignatureRequestDto(
    val signatureUrl: String,
)

@Serializable
data class UpdateTenantLogoRequestDto(
    val logoUrl: String?,
)
