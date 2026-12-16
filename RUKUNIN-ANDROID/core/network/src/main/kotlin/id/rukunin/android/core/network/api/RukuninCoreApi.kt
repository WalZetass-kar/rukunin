package id.rukunin.android.core.network.api

import id.rukunin.android.core.network.dto.AnnouncementsResponseDto
import id.rukunin.android.core.network.dto.CashAccountsResponseDto
import id.rukunin.android.core.network.dto.CreateAnnouncementRequestDto
import id.rukunin.android.core.network.dto.CreateCashAccountRequestDto
import id.rukunin.android.core.network.dto.CreateExpenseRequestDto
import id.rukunin.android.core.network.dto.CreateHouseholdRequestDto
import id.rukunin.android.core.network.dto.CreateResidentRequestDto
import id.rukunin.android.core.network.dto.ExpensesResponseDto
import id.rukunin.android.core.network.dto.FeeTypesResponseDto
import id.rukunin.android.core.network.dto.GenerateInvoicesRequestDto
import id.rukunin.android.core.network.dto.GenerateInvoicesResponseDto
import id.rukunin.android.core.network.dto.HouseholdsResponseDto
import id.rukunin.android.core.network.dto.InvoicesResponseDto
import id.rukunin.android.core.network.dto.LedgerEntriesResponseDto
import id.rukunin.android.core.network.dto.ManualIncomeRequestDto
import id.rukunin.android.core.network.dto.NewsListResponseDto
import id.rukunin.android.core.network.dto.PaymentMutationResponseDto
import id.rukunin.android.core.network.dto.PaymentSettingsDto
import id.rukunin.android.core.network.dto.PaymentSettingsResponseDto
import id.rukunin.android.core.network.dto.PaymentsResponseDto
import id.rukunin.android.core.network.dto.ReasonRequestDto
import id.rukunin.android.core.network.dto.RecordStaffPaymentRequestDto
import id.rukunin.android.core.network.dto.ReportSummaryDto
import id.rukunin.android.core.network.dto.ResidentPortalResponseDto
import id.rukunin.android.core.network.dto.SubmitResidentPaymentRequestDto
import id.rukunin.android.core.network.dto.UpdateAnnouncementRequestDto
import id.rukunin.android.core.network.dto.UpdateCashAccountRequestDto
import id.rukunin.android.core.network.dto.UpdateExpenseRequestDto
import id.rukunin.android.core.network.dto.UpdateHouseholdRequestDto
import id.rukunin.android.core.network.dto.UpdateInvoiceRequestDto
import id.rukunin.android.core.network.dto.UpdateResidentProfileRequestDto
import id.rukunin.android.core.network.dto.UpdateResidentRequestDto
import id.rukunin.android.core.network.dto.UpsertNewsRequestDto
import kotlinx.serialization.json.JsonObject
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path

interface RukuninCoreApi {
    // Resident Portal
    @GET("resident/portal")
    suspend fun getResidentPortal(): Response<ResidentPortalResponseDto>

    @PATCH("resident/profile")
    suspend fun updateResidentProfile(@Body body: UpdateResidentProfileRequestDto): Response<JsonObject>

    @POST("resident/payments")
    suspend fun submitResidentPayment(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: SubmitResidentPaymentRequestDto,
    ): Response<PaymentMutationResponseDto>

    // Households & Residents
    @GET("households")
    suspend fun getHouseholds(): Response<HouseholdsResponseDto>

    @POST("households")
    suspend fun createHousehold(@Body body: CreateHouseholdRequestDto): Response<JsonObject>

    @PATCH("households/{id}")
    suspend fun updateHousehold(
        @Path("id") householdId: String,
        @Body body: UpdateHouseholdRequestDto,
    ): Response<JsonObject>

    @DELETE("households/{id}")
    suspend fun deleteHousehold(@Path("id") householdId: String): Response<JsonObject>

    @POST("residents")
    suspend fun createResident(@Body body: CreateResidentRequestDto): Response<JsonObject>

    @PATCH("residents/{id}")
    suspend fun updateResident(
        @Path("id") residentId: String,
        @Body body: UpdateResidentRequestDto,
    ): Response<JsonObject>

    @DELETE("residents/{id}")
    suspend fun deleteResident(@Path("id") residentId: String): Response<JsonObject>

    // Billing & Payments
    @GET("fee-types")
    suspend fun getFeeTypes(): Response<FeeTypesResponseDto>

    @GET("invoices")
    suspend fun getInvoices(): Response<InvoicesResponseDto>

    @POST("invoices/generate")
    suspend fun generateInvoices(@Body body: GenerateInvoicesRequestDto): Response<GenerateInvoicesResponseDto>

    @POST("invoices/{id}/cancel")
    suspend fun cancelInvoice(
        @Path("id") invoiceId: String,
        @Body body: ReasonRequestDto,
    ): Response<JsonObject>

    @PATCH("invoices/{id}")
    suspend fun updateInvoice(
        @Path("id") invoiceId: String,
        @Body body: UpdateInvoiceRequestDto,
    ): Response<JsonObject>

    @DELETE("invoices/{id}")
    suspend fun deleteInvoice(@Path("id") invoiceId: String): Response<JsonObject>

    @GET("payments")
    suspend fun getPayments(): Response<PaymentsResponseDto>

    @POST("payments")
    suspend fun recordStaffPayment(
        @Header("Idempotency-Key") idempotencyKey: String,
        @Body body: RecordStaffPaymentRequestDto,
    ): Response<PaymentMutationResponseDto>

    @POST("payments/{id}/verify")
    suspend fun verifyPayment(@Path("id") paymentId: String): Response<JsonObject>

    @POST("payments/{id}/reject")
    suspend fun rejectPayment(
        @Path("id") paymentId: String,
        @Body body: ReasonRequestDto,
    ): Response<JsonObject>

    @POST("payments/{id}/reverse")
    suspend fun reversePayment(
        @Path("id") paymentId: String,
        @Body body: ReasonRequestDto,
    ): Response<JsonObject>

    @GET("tenant/payment-settings")
    suspend fun getPaymentSettings(): Response<PaymentSettingsResponseDto>

    @PATCH("tenant/payment-settings")
    suspend fun updatePaymentSettings(@Body body: PaymentSettingsDto): Response<PaymentSettingsResponseDto>

    // Finance & Reports
    @GET("cash-accounts")
    suspend fun getCashAccounts(): Response<CashAccountsResponseDto>

    @POST("cash-accounts")
    suspend fun createCashAccount(@Body body: CreateCashAccountRequestDto): Response<JsonObject>

    @PATCH("cash-accounts/{id}")
    suspend fun updateCashAccount(
        @Path("id") cashAccountId: String,
        @Body body: UpdateCashAccountRequestDto,
    ): Response<JsonObject>

    @DELETE("cash-accounts/{id}")
    suspend fun deleteCashAccount(@Path("id") cashAccountId: String): Response<JsonObject>

    @GET("expenses")
    suspend fun getExpenses(): Response<ExpensesResponseDto>

    @POST("expenses")
    suspend fun createExpense(@Body body: CreateExpenseRequestDto): Response<JsonObject>

    @PATCH("expenses/{id}")
    suspend fun updateExpense(
        @Path("id") expenseId: String,
        @Body body: UpdateExpenseRequestDto,
    ): Response<JsonObject>

    @DELETE("expenses/{id}")
    suspend fun deleteExpense(@Path("id") expenseId: String): Response<JsonObject>

    @POST("expenses/{id}/approve")
    suspend fun approveExpense(@Path("id") expenseId: String): Response<JsonObject>

    @POST("expenses/{id}/reject")
    suspend fun rejectExpense(
        @Path("id") expenseId: String,
        @Body body: ReasonRequestDto,
    ): Response<JsonObject>

    @POST("expenses/{id}/void")
    suspend fun voidExpense(
        @Path("id") expenseId: String,
        @Body body: ReasonRequestDto,
    ): Response<JsonObject>

    @GET("ledger/entries")
    suspend fun getLedgerEntries(): Response<LedgerEntriesResponseDto>

    @POST("ledger/manual-income")
    suspend fun recordManualIncome(@Body body: ManualIncomeRequestDto): Response<JsonObject>

    @GET("reports/summary")
    suspend fun getReportSummary(): Response<ReportSummaryDto>

    // Announcements
    @GET("announcements")
    suspend fun getAnnouncements(): Response<AnnouncementsResponseDto>

    @POST("announcements")
    suspend fun createAnnouncement(@Body body: CreateAnnouncementRequestDto): Response<JsonObject>

    @PATCH("announcements/{id}")
    suspend fun updateAnnouncement(
        @Path("id") announcementId: String,
        @Body body: UpdateAnnouncementRequestDto,
    ): Response<JsonObject>

    @DELETE("announcements/{id}")
    suspend fun deleteAnnouncement(@Path("id") announcementId: String): Response<JsonObject>

    // Berita Warga (Community News)
    @GET("news")
    suspend fun getPublishedNews(): Response<NewsListResponseDto>

    @GET("news/manage/list")
    suspend fun getManagedNews(): Response<NewsListResponseDto>

    @POST("news")
    suspend fun createNews(@Body body: UpsertNewsRequestDto): Response<JsonObject>

    @PUT("news/{id}")
    suspend fun updateNews(
        @Path("id") newsId: String,
        @Body body: UpsertNewsRequestDto,
    ): Response<JsonObject>

    @DELETE("news/{id}")
    suspend fun deleteNews(@Path("id") newsId: String): Response<JsonObject>
}
