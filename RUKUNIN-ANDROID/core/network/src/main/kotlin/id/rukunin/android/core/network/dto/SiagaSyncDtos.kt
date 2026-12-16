package id.rukunin.android.core.network.dto

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject

@Serializable
data class SyncPushRequestDto(
    val items: List<JsonObject>,
)

@Serializable
data class SyncPushItemResultDto(
    val clientId: String,
    val status: String, // synced | deduplicated | forbidden | invalid
    val entityId: String? = null,
)

@Serializable
data class SyncPushResponseDto(
    val results: List<SyncPushItemResultDto> = emptyList(),
)

@Serializable
data class SyncPullResponseDto(
    val serverTime: String,
    val recentSos: List<JsonObject> = emptyList(),
)
