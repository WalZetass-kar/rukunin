package id.rukunin.android.domain.repository

import id.rukunin.android.domain.model.ConnectivitySnapshot
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

interface ConnectionArbiter {
    val connectivityFlow: StateFlow<ConnectivitySnapshot>
    fun currentSnapshot(): ConnectivitySnapshot
    fun reportWebSocketState(connected: Boolean)
    fun reportLocalRadioState(nearbyPeers: Int, bridgeAvailable: Boolean)
}

interface OutboxSyncManager {
    fun observePendingCount(tenantId: String): Flow<Int>
    fun scheduleImmediateSync()
    suspend fun flushNow(): Int
    suspend fun pruneExpiredCaches()
}
