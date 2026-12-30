package id.rukunin.android.domain.repository

import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.CommunityPoll
import id.rukunin.android.domain.model.GuestLog
import id.rukunin.android.domain.model.InventorySnapshot
import id.rukunin.android.domain.model.LetterRequest
import id.rukunin.android.domain.model.NotificationsSnapshot
import id.rukunin.android.domain.model.ResidentReport

interface CommunityRepository {
    // Surat Pengantar
    suspend fun getLetters(): AppResult<List<LetterRequest>>
    suspend fun createLetter(
        letterType: String,
        applicantName: String,
        applicantNik: String?,
        houseCode: String?,
        purpose: String,
        notes: String?,
    ): AppResult<Unit>
    suspend fun reviewLetter(letterId: String, approve: Boolean, rejectionReason: String?): AppResult<Unit>
    suspend fun deleteLetter(letterId: String): AppResult<Unit>

    // Pengaduan Warga
    suspend fun getReports(): AppResult<List<ResidentReport>>
    suspend fun createReport(
        category: String,
        title: String,
        description: String,
        locationNote: String?,
        photoUrl: String?,
    ): AppResult<Unit>
    suspend fun updateReport(reportId: String, status: String, responseNote: String?): AppResult<Unit>
    suspend fun deleteReport(reportId: String): AppResult<Unit>

    // Buku Tamu 1x24 Jam
    suspend fun getGuests(): AppResult<List<GuestLog>>
    suspend fun createGuest(
        guestName: String,
        guestIdNumber: String?,
        guestPhone: String?,
        guestCount: Int,
        visitType: String,
        purpose: String,
        vehiclePlate: String?,
        houseCode: String?,
    ): AppResult<Unit>
    suspend fun checkoutGuest(guestId: String): AppResult<Unit>
    suspend fun deleteGuest(guestId: String): AppResult<Unit>

    // Musyawarah & Voting
    suspend fun getPolls(): AppResult<List<CommunityPoll>>
    suspend fun createPoll(title: String, description: String?, options: List<String>): AppResult<Unit>
    suspend fun castVote(pollId: String, optionId: String): AppResult<Unit>
    suspend fun updatePollStatus(pollId: String, status: String): AppResult<Unit>
    suspend fun deletePoll(pollId: String): AppResult<Unit>

    // Inventaris RT
    suspend fun getInventory(): AppResult<InventorySnapshot>
    suspend fun createAsset(
        name: String,
        category: String,
        totalQty: Int,
        condition: String,
        storageLocation: String?,
        notes: String?,
    ): AppResult<Unit>
    suspend fun deleteAsset(assetId: String): AppResult<Unit>
    suspend fun createLoan(
        assetId: String,
        qty: Int,
        purpose: String,
        neededDate: String,
        dueReturnDate: String?,
        houseCode: String?,
    ): AppResult<Unit>
    suspend fun reviewLoan(loanId: String, action: String, returnCondition: String?): AppResult<Unit>

    // Notifikasi In-App
    suspend fun getNotifications(): AppResult<NotificationsSnapshot>
    suspend fun markAllNotificationsRead(): AppResult<Unit>

    // Tanda Tangan Digital & Logo RT
    suspend fun getSignature(): AppResult<String?>
    suspend fun saveSignature(dataUrl: String): AppResult<String?>
    suspend fun deleteSignature(): AppResult<Unit>
    suspend fun updateTenantLogo(logoDataUrl: String?): AppResult<Unit>
}
