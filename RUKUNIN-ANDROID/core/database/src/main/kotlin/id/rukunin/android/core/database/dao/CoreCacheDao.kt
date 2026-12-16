package id.rukunin.android.core.database.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import id.rukunin.android.core.database.entity.CachedAnnouncement
import id.rukunin.android.core.database.entity.CachedHousehold
import id.rukunin.android.core.database.entity.CachedInvoice
import id.rukunin.android.core.database.entity.CachedPayment
import id.rukunin.android.core.database.entity.CachedResident
import id.rukunin.android.core.database.entity.CachedUser
import id.rukunin.android.core.database.entity.HouseholdWithResidents

@Dao
interface CoreCacheDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertUser(user: CachedUser)

    @Query("SELECT * FROM cached_users WHERE tenantId = :tenantId LIMIT 1")
    suspend fun getCachedUser(tenantId: String): CachedUser?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertHouseholds(items: List<CachedHousehold>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertResidents(items: List<CachedResident>)

    @Query("DELETE FROM cached_households WHERE tenantId = :tenantId")
    suspend fun clearHouseholds(tenantId: String)

    @Transaction
    @Query("SELECT * FROM cached_households WHERE tenantId = :tenantId ORDER BY houseCode ASC")
    suspend fun getHouseholdsWithResidents(tenantId: String): List<HouseholdWithResidents>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertInvoices(items: List<CachedInvoice>)

    @Query("DELETE FROM cached_invoices WHERE tenantId = :tenantId")
    suspend fun clearInvoices(tenantId: String)

    @Query("SELECT * FROM cached_invoices WHERE tenantId = :tenantId ORDER BY periodStart DESC, houseCode ASC")
    suspend fun getInvoices(tenantId: String): List<CachedInvoice>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPayments(items: List<CachedPayment>)

    @Query("DELETE FROM cached_payments WHERE tenantId = :tenantId")
    suspend fun clearPayments(tenantId: String)

    @Query("SELECT * FROM cached_payments WHERE tenantId = :tenantId ORDER BY paidAt DESC")
    suspend fun getPayments(tenantId: String): List<CachedPayment>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAnnouncements(items: List<CachedAnnouncement>)

    @Query("DELETE FROM cached_announcements WHERE tenantId = :tenantId")
    suspend fun clearAnnouncements(tenantId: String)

    @Query("SELECT * FROM cached_announcements WHERE tenantId = :tenantId ORDER BY publishedAt DESC")
    suspend fun getAnnouncements(tenantId: String): List<CachedAnnouncement>

    @Transaction
    suspend fun replaceHouseholdsAndResidents(
        tenantId: String,
        households: List<CachedHousehold>,
        residents: List<CachedResident>,
    ) {
        clearHouseholds(tenantId)
        upsertHouseholds(households)
        upsertResidents(residents)
    }

    @Transaction
    suspend fun replaceInvoices(tenantId: String, invoices: List<CachedInvoice>) {
        clearInvoices(tenantId)
        upsertInvoices(invoices)
    }

    @Transaction
    suspend fun replacePayments(tenantId: String, payments: List<CachedPayment>) {
        clearPayments(tenantId)
        upsertPayments(payments)
    }

    @Transaction
    suspend fun replaceAnnouncements(tenantId: String, announcements: List<CachedAnnouncement>) {
        clearAnnouncements(tenantId)
        upsertAnnouncements(announcements)
    }
}
