package id.rukunin.android.domain.model

data class LetterRequest(
    val id: String,
    val tenantName: String,
    val requesterUserId: String,
    val applicantName: String,
    val applicantNik: String?,
    val houseCode: String?,
    val letterType: String,
    val letterTypeLabel: String,
    val formalTitle: String,
    val purpose: String,
    val notes: String?,
    val status: String,
    val letterNumber: String?,
    val verifyCode: String?,
    val approvedByName: String?,
    val approvedSignatureUrl: String?,
    val approvedAt: String?,
    val rejectionReason: String?,
    val createdAt: String,
)

data class ResidentReport(
    val id: String,
    val reporterUserId: String,
    val reporterName: String,
    val houseCode: String?,
    val category: String,
    val title: String,
    val description: String,
    val photoUrl: String?,
    val locationNote: String?,
    val status: String,
    val responseNote: String?,
    val handledByName: String?,
    val resolvedAt: String?,
    val createdAt: String,
)

data class GuestLog(
    val id: String,
    val reportedByUserId: String,
    val reportedByName: String,
    val houseCode: String?,
    val guestName: String,
    val guestIdNumber: String?,
    val guestPhone: String?,
    val guestCount: Int,
    val visitType: String,
    val purpose: String,
    val vehiclePlate: String?,
    val checkInAt: String,
    val checkedOutAt: String?,
    val status: String,
)

data class PollOption(
    val id: String,
    val label: String,
    val votes: Int,
    val percentage: Int,
)

data class CommunityPoll(
    val id: String,
    val title: String,
    val description: String?,
    val createdByName: String,
    val status: String,
    val closesAt: String?,
    val createdAt: String,
    val totalVotes: Int,
    val options: List<PollOption>,
    val myOptionId: String?,
    val myHouseCode: String?,
)

data class InventoryAsset(
    val id: String,
    val name: String,
    val category: String,
    val totalQty: Int,
    val availableQty: Int,
    val condition: String,
    val storageLocation: String?,
    val notes: String?,
)

data class InventoryLoan(
    val id: String,
    val assetId: String,
    val assetName: String,
    val assetCategory: String,
    val borrowerUserId: String,
    val borrowerName: String,
    val houseCode: String?,
    val qty: Int,
    val purpose: String,
    val neededDate: String,
    val dueReturnDate: String?,
    val status: String,
    val approvedByName: String?,
    val returnedAt: String?,
    val notes: String?,
)

data class InventorySnapshot(
    val assets: List<InventoryAsset>,
    val loans: List<InventoryLoan>,
)

data class InAppNotification(
    val id: String,
    val category: String,
    val title: String,
    val body: String,
    val actionPath: String?,
    val isRead: Boolean,
    val createdAt: String,
)

data class NotificationsSnapshot(
    val notifications: List<InAppNotification>,
    val unreadCount: Int,
)
