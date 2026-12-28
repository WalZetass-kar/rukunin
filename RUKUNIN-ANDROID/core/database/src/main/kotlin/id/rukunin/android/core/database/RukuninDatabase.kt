package id.rukunin.android.core.database

import androidx.room.Database
import androidx.room.RoomDatabase
import id.rukunin.android.core.database.dao.CoreCacheDao
import id.rukunin.android.core.database.dao.SiagaAndOutboxDao
import id.rukunin.android.core.database.entity.CachedAnnouncement
import id.rukunin.android.core.database.entity.CachedHousehold
import id.rukunin.android.core.database.entity.CachedInvoice
import id.rukunin.android.core.database.entity.CachedLocation
import id.rukunin.android.core.database.entity.CachedMemberStatus
import id.rukunin.android.core.database.entity.CachedMessage
import id.rukunin.android.core.database.entity.CachedPayment
import id.rukunin.android.core.database.entity.CachedResident
import id.rukunin.android.core.database.entity.CachedSOS
import id.rukunin.android.core.database.entity.CachedSiagaGroup
import id.rukunin.android.core.database.entity.CachedUser
import id.rukunin.android.core.database.entity.DeviceSession
import id.rukunin.android.core.database.entity.PendingSyncOperation

@Database(
    entities = [
        CachedUser::class,
        CachedHousehold::class,
        CachedResident::class,
        CachedInvoice::class,
        CachedPayment::class,
        CachedAnnouncement::class,
        CachedSiagaGroup::class,
        CachedMessage::class,
        CachedSOS::class,
        CachedLocation::class,
        CachedMemberStatus::class,
        PendingSyncOperation::class,
        DeviceSession::class,
    ],
    version = 2,
    exportSchema = true,
)
abstract class RukuninDatabase : RoomDatabase() {
    abstract fun coreCacheDao(): CoreCacheDao
    abstract fun siagaAndOutboxDao(): SiagaAndOutboxDao
}
