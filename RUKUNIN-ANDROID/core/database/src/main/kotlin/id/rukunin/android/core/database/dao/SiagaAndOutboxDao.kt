package id.rukunin.android.core.database.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import id.rukunin.android.core.database.entity.CachedLocation
import id.rukunin.android.core.database.entity.CachedMemberStatus
import id.rukunin.android.core.database.entity.CachedMessage
import id.rukunin.android.core.database.entity.CachedSOS
import id.rukunin.android.core.database.entity.CachedSiagaGroup
import id.rukunin.android.core.database.entity.DeviceSession
import id.rukunin.android.core.database.entity.PendingSyncOperation
import kotlinx.coroutines.flow.Flow

@Dao
interface SiagaAndOutboxDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGroups(groups: List<CachedSiagaGroup>)

    @Query("SELECT * FROM cached_siaga_groups WHERE tenantId = :tenantId AND isActive = 1")
    fun observeGroups(tenantId: String): Flow<List<CachedSiagaGroup>>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertMessageIgnoreDuplicate(msg: CachedMessage): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMessages(messages: List<CachedMessage>)

    @Query("SELECT * FROM cached_messages WHERE tenantId = :tenantId AND groupId = :groupId ORDER BY originCreatedAtEpochMs ASC")
    fun observeGroupMessages(tenantId: String, groupId: String): Flow<List<CachedMessage>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSosAlerts(alerts: List<CachedSOS>)

    @Query("SELECT * FROM cached_sos_alerts WHERE tenantId = :tenantId ORDER BY triggeredAtEpochMs DESC")
    fun observeSosAlerts(tenantId: String): Flow<List<CachedSOS>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLocations(locations: List<CachedLocation>)

    @Query("SELECT * FROM cached_locations WHERE tenantId = :tenantId AND groupId = :groupId")
    fun observeLocations(tenantId: String, groupId: String): Flow<List<CachedLocation>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMemberStatuses(statuses: List<CachedMemberStatus>)

    @Query("SELECT * FROM cached_member_statuses WHERE tenantId = :tenantId")
    fun observeMemberStatuses(tenantId: String): Flow<List<CachedMemberStatus>>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun enqueueSyncOperation(op: PendingSyncOperation): Long

    @Query(
        "SELECT * FROM pending_sync_operations " +
            "WHERE tenantId = :tenantId AND state IN ('PENDING', 'RELAYED_P2P') " +
            "AND nextRetryAtEpochMs <= :nowEpochMs AND expiresAtEpochMs > :nowEpochMs " +
            "ORDER BY priority ASC, createdAtEpochMs ASC LIMIT :limit",
    )
    suspend fun getDueOutboxBatch(tenantId: String, nowEpochMs: Long, limit: Int = 50): List<PendingSyncOperation>

    @Query("SELECT COUNT(*) FROM pending_sync_operations WHERE tenantId = :tenantId AND state IN ('PENDING', 'IN_FLIGHT', 'RELAYED_P2P')")
    fun observePendingCount(tenantId: String): Flow<Int>

    @Query("UPDATE pending_sync_operations SET state = :state WHERE operationId IN (:ids)")
    suspend fun updateOutboxState(ids: List<String>, state: String)

    @Query("UPDATE pending_sync_operations SET retryCount = retryCount + 1, nextRetryAtEpochMs = :nextRetryAt WHERE operationId = :id")
    suspend fun bumpOutboxRetry(id: String, nextRetryAt: Long)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDeviceSession(session: DeviceSession)

    @Query("SELECT * FROM device_sessions WHERE tenantId = :tenantId AND userId = :userId LIMIT 1")
    suspend fun getDeviceSession(tenantId: String, userId: String): DeviceSession?

    // TTL Housekeeping
    @Query("DELETE FROM cached_locations WHERE expiresAtEpochMs < :cutoffEpochMs")
    suspend fun pruneExpiredLocations(cutoffEpochMs: Long)

    @Query("DELETE FROM pending_sync_operations WHERE (state = 'SYNCED' AND createdAtEpochMs < :syncedCutoff) OR expiresAtEpochMs < :nowEpochMs")
    suspend fun pruneOldOutbox(syncedCutoff: Long, nowEpochMs: Long)
}
