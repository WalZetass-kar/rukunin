package id.rukunin.android.domain.repository

import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.Announcement
import id.rukunin.android.domain.model.CashAccount
import id.rukunin.android.domain.model.CommunityNews
import id.rukunin.android.domain.model.Expense
import id.rukunin.android.domain.model.FeeType
import id.rukunin.android.domain.model.FinancialSummary
import id.rukunin.android.domain.model.Household
import id.rukunin.android.domain.model.InvitationSummary
import id.rukunin.android.domain.model.Invoice
import id.rukunin.android.domain.model.JoinRequestSummary
import id.rukunin.android.domain.model.LedgerEntry
import id.rukunin.android.domain.model.Payment
import id.rukunin.android.domain.model.PaymentAllocation
import id.rukunin.android.domain.model.PaymentSettings
import id.rukunin.android.domain.model.ResidentPortalData

interface ResidentRepository {
    suspend fun getResidentPortal(): AppResult<ResidentPortalData>
    suspend fun updateOwnProfile(fullName: String, phone: String?): AppResult<Unit>
    suspend fun updateOwnHouseLocation(latitude: Double?, longitude: Double?): AppResult<Unit>
    suspend fun getHouseholds(): AppResult<List<Household>>
    suspend fun createHousehold(
        houseCode: String,
        addressDetail: String?,
        occupancyStatus: String,
        latitude: Double? = null,
        longitude: Double? = null,
        primaryResidentName: String?,
        primaryResidentPhone: String?,
        primaryResidentNik: String? = null,
        primaryResidentNoKk: String? = null,
        primaryResidentBirthPlace: String? = null,
        primaryResidentBirthDate: String? = null,
        primaryResidentGender: String? = null,
        primaryResidentOccupation: String? = null,
        primaryResidentResidencyStatus: String? = null,
    ): AppResult<Unit>

    suspend fun updateHousehold(
        householdId: String,
        houseCode: String,
        addressDetail: String?,
        occupancyStatus: String,
        latitude: Double? = null,
        longitude: Double? = null,
    ): AppResult<Unit>

    suspend fun updateHouseholdLocation(
        householdId: String,
        latitude: Double?,
        longitude: Double?,
    ): AppResult<Unit>

    suspend fun deleteHousehold(householdId: String): AppResult<Unit>

    suspend fun addResident(
        householdId: String,
        fullName: String,
        phone: String?,
        relationship: String,
        isPrimaryPayer: Boolean,
        nik: String? = null,
        noKk: String? = null,
        birthPlace: String? = null,
        birthDate: String? = null,
        gender: String? = null,
        occupation: String? = null,
        residencyStatus: String? = "tetap",
    ): AppResult<Unit>

    suspend fun updateResident(
        residentId: String,
        fullName: String,
        phone: String?,
        relationship: String?,
        status: String?,
        isPrimaryPayer: Boolean,
        nik: String? = null,
        noKk: String? = null,
        birthPlace: String? = null,
        birthDate: String? = null,
        gender: String? = null,
        occupation: String? = null,
        residencyStatus: String? = null,
    ): AppResult<Unit>

    suspend fun deleteResident(residentId: String): AppResult<Unit>

    suspend fun getInvitations(): AppResult<List<InvitationSummary>>
    suspend fun createInvitation(purpose: String = "resident_join", assignedRole: String = "resident", expiresInDays: Int = 14): AppResult<Unit>
    suspend fun revokeInvitation(invitationId: String): AppResult<Unit>
    suspend fun getJoinRequests(): AppResult<List<JoinRequestSummary>>
    suspend fun approveJoinRequest(joinRequestId: String, createHouseholdFromRequest: Boolean = true): AppResult<Unit>
    suspend fun rejectJoinRequest(joinRequestId: String, reason: String): AppResult<Unit>
}

interface BillingRepository {
    suspend fun getFeeTypes(): AppResult<List<FeeType>>
    suspend fun createFeeType(
        cashAccountId: String,
        name: String,
        amount: String,
        frequency: String = "monthly",
        dueDay: Int = 10,
    ): AppResult<Unit>

    suspend fun setFeeTypeActive(feeTypeId: String, isActive: Boolean): AppResult<Unit>
    suspend fun getInvoices(): AppResult<List<Invoice>>
    suspend fun generateInvoices(
        feeTypeId: String,
        periodLabel: String,
        periodStart: String,
        periodEnd: String,
        dueDate: String,
    ): AppResult<Pair<Int, Int>>

    suspend fun updateInvoice(
        invoiceId: String,
        amount: String,
        dueDate: String,
    ): AppResult<Unit>

    suspend fun cancelInvoice(invoiceId: String, reason: String): AppResult<Unit>
    suspend fun deleteInvoice(invoiceId: String): AppResult<Unit>
}

interface PaymentRepository {
    suspend fun getPayments(): AppResult<List<Payment>>
    suspend fun submitResidentPayment(
        idempotencyKey: String,
        amount: String,
        channel: String,
        referenceNumber: String?,
        proofLabel: String?,
        proofDataUrl: String?,
        note: String?,
        allocations: List<PaymentAllocation>,
    ): AppResult<Payment>

    suspend fun recordStaffPayment(
        idempotencyKey: String,
        householdId: String,
        amount: String,
        channel: String,
        referenceNumber: String?,
        proofLabel: String?,
        proofDataUrl: String?,
        note: String?,
        allocations: List<PaymentAllocation>,
    ): AppResult<Payment>

    suspend fun verifyPayment(paymentId: String): AppResult<Unit>
    suspend fun rejectPayment(paymentId: String, reason: String): AppResult<Unit>
    suspend fun reversePayment(paymentId: String, reason: String): AppResult<Unit>
    suspend fun getPaymentSettings(): AppResult<PaymentSettings>
    suspend fun updatePaymentSettings(
        qrisImageUrl: String?,
        qrisLabel: String?,
        bankAccountInfo: String?,
        qrisPayload: String? = null,
    ): AppResult<PaymentSettings>
}

interface FinanceRepository {
    suspend fun getSummary(): AppResult<FinancialSummary>
    suspend fun getCashAccounts(): AppResult<List<CashAccount>>
    suspend fun createCashAccount(name: String, accountType: String, openingBalance: String): AppResult<Unit>
    suspend fun updateCashAccount(cashAccountId: String, name: String, accountType: String): AppResult<Unit>
    suspend fun deleteCashAccount(cashAccountId: String): AppResult<Unit>
    suspend fun getExpenses(): AppResult<List<Expense>>
    suspend fun createExpense(
        cashAccountId: String?,
        fundingSourceLabel: String? = null,
        category: String,
        description: String,
        amount: String,
        expenseDate: String,
        proofLabel: String?,
    ): AppResult<Unit>

    suspend fun updateExpense(
        expenseId: String,
        category: String,
        description: String,
        amount: String,
        expenseDate: String,
        proofLabel: String?,
        fundingSourceLabel: String? = null,
    ): AppResult<Unit>

    suspend fun deleteExpense(expenseId: String): AppResult<Unit>

    suspend fun approveExpense(expenseId: String): AppResult<Unit>
    suspend fun rejectExpense(expenseId: String, reason: String): AppResult<Unit>
    suspend fun voidExpense(expenseId: String, reason: String): AppResult<Unit>
    suspend fun getLedgerEntries(): AppResult<List<LedgerEntry>>
    suspend fun recordManualIncome(
        cashAccountId: String,
        amount: String,
        description: String,
    ): AppResult<Unit>
}

interface AnnouncementRepository {
    suspend fun getAnnouncements(): AppResult<List<Announcement>>
    suspend fun createAnnouncement(
        title: String,
        body: String,
        category: String,
        visibility: String,
    ): AppResult<Unit>

    suspend fun updateAnnouncement(
        announcementId: String,
        title: String,
        body: String,
        category: String,
        visibility: String,
    ): AppResult<Unit>

    suspend fun deleteAnnouncement(announcementId: String): AppResult<Unit>

    suspend fun getPublishedNews(): AppResult<List<CommunityNews>>
    suspend fun getManagedNews(): AppResult<List<CommunityNews>>
    suspend fun createNews(
        title: String,
        category: String,
        summary: String,
        content: String,
        coverImageUrl: String?,
        galleryImageUrls: List<String>,
        location: String?,
        eventDate: String?,
    ): AppResult<Unit>

    suspend fun updateNews(
        newsId: String,
        title: String,
        category: String,
        summary: String,
        content: String,
        coverImageUrl: String?,
        galleryImageUrls: List<String>,
        location: String?,
        eventDate: String?,
    ): AppResult<Unit>

    suspend fun deleteNews(newsId: String): AppResult<Unit>
}
