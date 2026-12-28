package id.rukunin.android.core.database.entity

import androidx.room.Embedded
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey
import androidx.room.Relation

@Entity(
    tableName = "cached_users",
    indices = [Index(value = ["tenantId", "role"])],
)
data class CachedUser(
    @PrimaryKey val userId: String,
    val tenantId: String,
    val membershipId: String,
    val role: String,
    val tenantName: String,
    val tenantCode: String,
    val fullName: String,
    val email: String,
    val phone: String?,
    val qrisLabel: String?,
    val bankAccountInfo: String?,
    val syncedAtEpochMs: Long,
)

@Entity(
    tableName = "cached_households",
    indices = [Index(value = ["tenantId", "houseCode"])],
)
data class CachedHousehold(
    @PrimaryKey val id: String,
    val tenantId: String,
    val houseCode: String,
    val addressDetail: String?,
    val occupancyStatus: String,
    val outstandingAmount: String,
    val syncedAtEpochMs: Long,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

@Entity(
    tableName = "cached_residents",
    foreignKeys = [
        ForeignKey(
            entity = CachedHousehold::class,
            parentColumns = ["id"],
            childColumns = ["householdId"],
            onDelete = ForeignKey.CASCADE,
        ),
    ],
    indices = [
        Index(value = ["tenantId", "householdId"]),
        Index(value = ["householdId"]),
    ],
)
data class CachedResident(
    @PrimaryKey val id: String,
    val tenantId: String,
    val householdId: String,
    val fullName: String,
    val phone: String?,
    val relationship: String?,
    val isPrimaryPayer: Boolean,
    val status: String,
)

data class HouseholdWithResidents(
    @Embedded val household: CachedHousehold,
    @Relation(
        parentColumn = "id",
        entityColumn = "householdId",
    )
    val residents: List<CachedResident>,
)

@Entity(
    tableName = "cached_invoices",
    indices = [
        Index(value = ["tenantId", "status", "dueDate"]),
        Index(value = ["tenantId", "householdId"]),
    ],
)
data class CachedInvoice(
    @PrimaryKey val id: String,
    val tenantId: String,
    val householdId: String,
    val houseCode: String,
    val feeTypeId: String,
    val feeNameSnapshot: String,
    val periodLabel: String,
    val periodStart: String,
    val periodEnd: String,
    val dueDate: String,
    val amount: String,
    val paidAmount: String,
    val status: String,
    val cancelReason: String?,
    val syncedAtEpochMs: Long,
)

@Entity(
    tableName = "cached_payments",
    indices = [Index(value = ["tenantId", "paidAt", "status"])],
)
data class CachedPayment(
    @PrimaryKey val id: String,
    val tenantId: String,
    val householdId: String,
    val houseCode: String,
    val amount: String,
    val channel: String,
    val referenceNumber: String?,
    val proofLabel: String?,
    val status: String,
    val paidAt: String,
    val rejectionReason: String?,
    val reversalReason: String?,
    val note: String?,
    val syncedAtEpochMs: Long,
)

@Entity(
    tableName = "cached_announcements",
    indices = [Index(value = ["tenantId", "publishedAt"])],
)
data class CachedAnnouncement(
    @PrimaryKey val id: String,
    val tenantId: String,
    val title: String,
    val body: String,
    val category: String,
    val visibility: String,
    val publishedAt: String,
    val syncedAtEpochMs: Long,
)

@Entity(
    tableName = "cached_siaga_groups",
    indices = [Index(value = ["tenantId", "isDefault", "isActive"])],
)
data class CachedSiagaGroup(
    @PrimaryKey val id: String,
    val tenantId: String,
    val name: String,
    val slug: String,
    val groupType: String,
    val groupRole: String,
    val canPtt: Boolean,
    val canSendSos: Boolean,
    val canShareLocation: Boolean,
    val canActAsBridge: Boolean,
    val canOverridePtt: Boolean,
    val isMutedByAdmin: Boolean,
    val pttMaxDurationSec: Int,
    val isDefault: Boolean,
    val isActive: Boolean,
    val defaultChannelId: String?,
    val syncedAtEpochMs: Long,
    val defaultChannelPttAdminOnly: Boolean = true,
)

@Entity(
    tableName = "cached_messages",
    foreignKeys = [
        ForeignKey(
            entity = CachedSiagaGroup::class,
            parentColumns = ["id"],
            childColumns = ["groupId"],
            onDelete = ForeignKey.CASCADE,
        ),
    ],
    indices = [
        Index(value = ["tenantId", "groupId", "originCreatedAtEpochMs"]),
        Index(value = ["groupId"]),
        Index(value = ["serverId"]),
    ],
)
data class CachedMessage(
    @PrimaryKey val clientMessageId: String,
    val serverId: String?,
    val tenantId: String,
    val groupId: String,
    val channelId: String?,
    val senderUserId: String,
    val senderName: String,
    val messageType: String,
    val content: String,
    val encryptionScheme: String,
    val originMode: String,
    val deliveryStatus: String,
    val hopCount: Int,
    val originCreatedAtEpochMs: Long,
    val expiresAtEpochMs: Long?,
)

@Entity(
    tableName = "cached_sos_alerts",
    indices = [
        Index(value = ["tenantId", "status", "triggeredAtEpochMs"]),
        Index(value = ["serverId"]),
    ],
)
data class CachedSOS(
    @PrimaryKey val clientSosId: String,
    val serverId: String?,
    val tenantId: String,
    val groupId: String,
    val senderUserId: String,
    val senderName: String,
    val emergencyType: String,
    val severity: String,
    val title: String,
    val description: String?,
    val latitude: Double?,
    val longitude: Double?,
    val accuracyMeters: Int?,
    val locationFreshness: String,
    val status: String,
    val escalationLevel: Int,
    val originMode: String,
    val deliveryState: String,
    val hopCount: Int,
    val triggeredAtEpochMs: Long,
)

@Entity(
    tableName = "cached_locations",
    indices = [Index(value = ["tenantId", "groupId", "expiresAtEpochMs"])],
)
data class CachedLocation(
    @PrimaryKey val userId: String,
    val tenantId: String,
    val groupId: String,
    val fullName: String,
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Int?,
    val freshnessState: String,
    val recordedAtEpochMs: Long,
    val expiresAtEpochMs: Long,
)

@Entity(
    tableName = "cached_member_statuses",
    indices = [Index(value = ["tenantId", "safetyStatus", "expiresAtEpochMs"])],
)
data class CachedMemberStatus(
    @PrimaryKey val userId: String,
    val tenantId: String,
    val fullName: String,
    val safetyStatus: String,
    val statusNote: String?,
    val clientUpdatedAtEpochMs: Long,
    val expiresAtEpochMs: Long,
)

@Entity(
    tableName = "pending_sync_operations",
    indices = [
        Index(value = ["tenantId", "state", "priority", "nextRetryAtEpochMs"]),
        Index(value = ["dedupKey"], unique = true),
    ],
)
data class PendingSyncOperation(
    @PrimaryKey val operationId: String,
    val tenantId: String,
    val dedupKey: String,
    val operationType: String,
    val priority: Int,
    val payloadJson: String,
    val transportAttempted: String,
    val state: String,
    val retryCount: Int,
    val nextRetryAtEpochMs: Long,
    val createdAtEpochMs: Long,
    val expiresAtEpochMs: Long,
)

@Entity(
    tableName = "device_sessions",
    indices = [Index(value = ["tenantId", "userId", "trustStatus"])],
)
data class DeviceSession(
    @PrimaryKey val deviceUuid: String,
    val serverDeviceId: String?,
    val tenantId: String,
    val userId: String,
    val deviceName: String,
    val trustStatus: String,
    val offlineTicketJson: String?,
    val ticketExpiresAtEpochMs: Long?,
    val supportsWifiDirect: Boolean,
    val supportsBle: Boolean,
    val lastSyncedAtEpochMs: Long,
)
