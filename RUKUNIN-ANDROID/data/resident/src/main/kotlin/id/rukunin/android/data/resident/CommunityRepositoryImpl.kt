package id.rukunin.android.data.resident

import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.common.map
import id.rukunin.android.core.network.ApiCallExecutor
import id.rukunin.android.core.network.api.RukuninCoreApi
import id.rukunin.android.core.network.dto.CastVoteRequestDto
import id.rukunin.android.core.network.dto.CreateAssetRequestDto
import id.rukunin.android.core.network.dto.CreateGuestRequestDto
import id.rukunin.android.core.network.dto.CreateLetterRequestDto
import id.rukunin.android.core.network.dto.CreateLoanRequestDto
import id.rukunin.android.core.network.dto.CreatePollRequestDto
import id.rukunin.android.core.network.dto.CreateResidentReportRequestDto
import id.rukunin.android.core.network.dto.ReviewLetterRequestDto
import id.rukunin.android.core.network.dto.ReviewLoanRequestDto
import id.rukunin.android.core.network.dto.SaveSignatureRequestDto
import id.rukunin.android.core.network.dto.UpdatePollStatusRequestDto
import id.rukunin.android.core.network.dto.UpdateResidentReportRequestDto
import id.rukunin.android.core.network.dto.UpdateTenantLogoRequestDto
import id.rukunin.android.domain.model.CommunityPoll
import id.rukunin.android.domain.model.GuestLog
import id.rukunin.android.domain.model.InAppNotification
import id.rukunin.android.domain.model.InventoryAsset
import id.rukunin.android.domain.model.InventoryLoan
import id.rukunin.android.domain.model.InventorySnapshot
import id.rukunin.android.domain.model.LetterRequest
import id.rukunin.android.domain.model.NotificationsSnapshot
import id.rukunin.android.domain.model.PollOption
import id.rukunin.android.domain.model.ResidentReport
import id.rukunin.android.domain.repository.CommunityRepository
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class CommunityRepositoryImpl @Inject constructor(
    private val coreApi: RukuninCoreApi,
    private val executor: ApiCallExecutor,
) : CommunityRepository {

    override suspend fun getLetters(): AppResult<List<LetterRequest>> =
        executor.execute { coreApi.getLetters() }.map { res ->
            res.letters.map {
                LetterRequest(
                    id = it.id,
                    tenantName = it.tenantName,
                    requesterUserId = it.requesterUserId,
                    applicantName = it.applicantName,
                    applicantNik = it.applicantNik,
                    houseCode = it.houseCode,
                    letterType = it.letterType,
                    letterTypeLabel = it.letterTypeLabel,
                    formalTitle = it.formalTitle,
                    purpose = it.purpose,
                    notes = it.notes,
                    status = it.status,
                    letterNumber = it.letterNumber,
                    verifyCode = it.verifyCode,
                    approvedByName = it.approvedByName,
                    approvedSignatureUrl = it.approvedSignatureUrl,
                    approvedAt = it.approvedAt,
                    rejectionReason = it.rejectionReason,
                    createdAt = it.createdAt,
                )
            }
        }

    override suspend fun createLetter(
        letterType: String,
        applicantName: String,
        applicantNik: String?,
        houseCode: String?,
        purpose: String,
        notes: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.createLetter(
            CreateLetterRequestDto(
                letterType = letterType,
                applicantName = applicantName,
                applicantNik = applicantNik?.takeIf { it.isNotBlank() },
                houseCode = houseCode?.takeIf { it.isNotBlank() },
                purpose = purpose,
                notes = notes?.takeIf { it.isNotBlank() },
            ),
        )
    }.map { }

    override suspend fun reviewLetter(
        letterId: String,
        approve: Boolean,
        rejectionReason: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.reviewLetter(
            letterId,
            ReviewLetterRequestDto(
                action = if (approve) "approve" else "reject",
                rejectionReason = rejectionReason?.takeIf { it.isNotBlank() },
            ),
        )
    }.map { }

    override suspend fun deleteLetter(letterId: String): AppResult<Unit> =
        executor.execute { coreApi.deleteLetter(letterId) }.map { }

    override suspend fun getReports(): AppResult<List<ResidentReport>> =
        executor.execute { coreApi.getResidentReports() }.map { res ->
            res.reports.map {
                ResidentReport(
                    id = it.id,
                    reporterUserId = it.reporterUserId,
                    reporterName = it.reporterName,
                    houseCode = it.houseCode,
                    category = it.category,
                    title = it.title,
                    description = it.description,
                    photoUrl = it.photoUrl,
                    locationNote = it.locationNote,
                    status = it.status,
                    responseNote = it.responseNote,
                    handledByName = it.handledByName,
                    resolvedAt = it.resolvedAt,
                    createdAt = it.createdAt,
                )
            }
        }

    override suspend fun createReport(
        category: String,
        title: String,
        description: String,
        locationNote: String?,
        photoUrl: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.createResidentReport(
            CreateResidentReportRequestDto(
                category = category,
                title = title,
                description = description,
                locationNote = locationNote?.takeIf { it.isNotBlank() },
                photoUrl = photoUrl?.takeIf { it.isNotBlank() },
            ),
        )
    }.map { }

    override suspend fun updateReport(
        reportId: String,
        status: String,
        responseNote: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.updateResidentReport(
            reportId,
            UpdateResidentReportRequestDto(
                status = status,
                responseNote = responseNote?.takeIf { it.isNotBlank() },
            ),
        )
    }.map { }

    override suspend fun deleteReport(reportId: String): AppResult<Unit> =
        executor.execute { coreApi.deleteResidentReport(reportId) }.map { }

    override suspend fun getGuests(): AppResult<List<GuestLog>> =
        executor.execute { coreApi.getGuests() }.map { res ->
            res.guests.map {
                GuestLog(
                    id = it.id,
                    reportedByUserId = it.reportedByUserId,
                    reportedByName = it.reportedByName,
                    houseCode = it.houseCode,
                    guestName = it.guestName,
                    guestIdNumber = it.guestIdNumber,
                    guestPhone = it.guestPhone,
                    guestCount = it.guestCount,
                    visitType = it.visitType,
                    purpose = it.purpose,
                    vehiclePlate = it.vehiclePlate,
                    checkInAt = it.checkInAt,
                    checkedOutAt = it.checkedOutAt,
                    status = it.status,
                )
            }
        }

    override suspend fun createGuest(
        guestName: String,
        guestIdNumber: String?,
        guestPhone: String?,
        guestCount: Int,
        visitType: String,
        purpose: String,
        vehiclePlate: String?,
        houseCode: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.createGuest(
            CreateGuestRequestDto(
                guestName = guestName,
                guestIdNumber = guestIdNumber?.takeIf { it.isNotBlank() },
                guestPhone = guestPhone?.takeIf { it.isNotBlank() },
                guestCount = guestCount.coerceIn(1, 50),
                visitType = visitType,
                purpose = purpose,
                vehiclePlate = vehiclePlate?.takeIf { it.isNotBlank() },
                houseCode = houseCode?.takeIf { it.isNotBlank() },
            ),
        )
    }.map { }

    override suspend fun checkoutGuest(guestId: String): AppResult<Unit> =
        executor.execute { coreApi.checkoutGuest(guestId) }.map { }

    override suspend fun deleteGuest(guestId: String): AppResult<Unit> =
        executor.execute { coreApi.deleteGuest(guestId) }.map { }

    override suspend fun getPolls(): AppResult<List<CommunityPoll>> =
        executor.execute { coreApi.getPolls() }.map { res ->
            res.polls.map { p ->
                CommunityPoll(
                    id = p.id,
                    title = p.title,
                    description = p.description,
                    createdByName = p.createdByName,
                    status = p.status,
                    closesAt = p.closesAt,
                    createdAt = p.createdAt,
                    totalVotes = p.totalVotes,
                    options = p.options.map { o -> PollOption(o.id, o.label, o.votes, o.percentage) },
                    myOptionId = p.myVote?.optionId,
                    myHouseCode = res.myHouseCode,
                )
            }
        }

    override suspend fun createPoll(
        title: String,
        description: String?,
        options: List<String>,
    ): AppResult<Unit> = executor.execute {
        coreApi.createPoll(
            CreatePollRequestDto(
                title = title,
                description = description?.takeIf { it.isNotBlank() },
                options = options,
            ),
        )
    }.map { }

    override suspend fun castVote(pollId: String, optionId: String): AppResult<Unit> =
        executor.execute { coreApi.castPollVote(pollId, CastVoteRequestDto(optionId = optionId)) }.map { }

    override suspend fun updatePollStatus(pollId: String, status: String): AppResult<Unit> =
        executor.execute { coreApi.updatePollStatus(pollId, UpdatePollStatusRequestDto(status = status)) }.map { }

    override suspend fun deletePoll(pollId: String): AppResult<Unit> =
        executor.execute { coreApi.deletePoll(pollId) }.map { }

    override suspend fun getInventory(): AppResult<InventorySnapshot> =
        executor.execute { coreApi.getInventory() }.map { res ->
            InventorySnapshot(
                assets = res.assets.map {
                    InventoryAsset(
                        id = it.id,
                        name = it.name,
                        category = it.category,
                        totalQty = it.totalQty,
                        availableQty = it.availableQty,
                        condition = it.condition,
                        storageLocation = it.storageLocation,
                        notes = it.notes,
                    )
                },
                loans = res.loans.map {
                    InventoryLoan(
                        id = it.id,
                        assetId = it.assetId,
                        assetName = it.assetName,
                        assetCategory = it.assetCategory,
                        borrowerUserId = it.borrowerUserId,
                        borrowerName = it.borrowerName,
                        houseCode = it.houseCode,
                        qty = it.qty,
                        purpose = it.purpose,
                        neededDate = it.neededDate,
                        dueReturnDate = it.dueReturnDate,
                        status = it.status,
                        approvedByName = it.approvedByName,
                        returnedAt = it.returnedAt,
                        notes = it.notes,
                    )
                },
            )
        }

    override suspend fun createAsset(
        name: String,
        category: String,
        totalQty: Int,
        condition: String,
        storageLocation: String?,
        notes: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.createAsset(
            CreateAssetRequestDto(
                name = name,
                category = category,
                totalQty = totalQty.coerceAtLeast(1),
                condition = condition,
                storageLocation = storageLocation?.takeIf { it.isNotBlank() },
                notes = notes?.takeIf { it.isNotBlank() },
            ),
        )
    }.map { }

    override suspend fun deleteAsset(assetId: String): AppResult<Unit> =
        executor.execute { coreApi.deleteAsset(assetId) }.map { }

    override suspend fun createLoan(
        assetId: String,
        qty: Int,
        purpose: String,
        neededDate: String,
        dueReturnDate: String?,
        houseCode: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.createLoan(
            CreateLoanRequestDto(
                assetId = assetId,
                qty = qty.coerceAtLeast(1),
                purpose = purpose,
                neededDate = neededDate,
                dueReturnDate = dueReturnDate?.takeIf { it.isNotBlank() },
                houseCode = houseCode?.takeIf { it.isNotBlank() },
            ),
        )
    }.map { }

    override suspend fun reviewLoan(
        loanId: String,
        action: String,
        returnCondition: String?,
    ): AppResult<Unit> = executor.execute {
        coreApi.reviewLoan(
            loanId,
            ReviewLoanRequestDto(
                action = action,
                returnCondition = returnCondition?.takeIf { it.isNotBlank() },
            ),
        )
    }.map { }

    override suspend fun getNotifications(): AppResult<NotificationsSnapshot> =
        executor.execute { coreApi.getNotifications() }.map { res ->
            NotificationsSnapshot(
                notifications = res.notifications.map {
                    InAppNotification(
                        id = it.id,
                        category = it.category,
                        title = it.title,
                        body = it.body,
                        actionPath = it.actionPath,
                        isRead = it.isRead,
                        createdAt = it.createdAt,
                    )
                },
                unreadCount = res.unreadCount,
            )
        }

    override suspend fun markAllNotificationsRead(): AppResult<Unit> =
        executor.execute { coreApi.markAllNotificationsRead() }.map { }

    override suspend fun getSignature(): AppResult<String?> =
        executor.execute { coreApi.getSignature() }.map { it.signatureUrl }

    override suspend fun saveSignature(dataUrl: String): AppResult<String?> =
        executor.execute { coreApi.saveSignature(SaveSignatureRequestDto(signatureUrl = dataUrl)) }.map { it.signatureUrl }

    override suspend fun deleteSignature(): AppResult<Unit> =
        executor.execute { coreApi.deleteSignature() }.map { }

    override suspend fun updateTenantLogo(logoDataUrl: String?): AppResult<Unit> =
        executor.execute { coreApi.updateTenantLogo(UpdateTenantLogoRequestDto(logoUrl = logoDataUrl)) }.map { }
}
