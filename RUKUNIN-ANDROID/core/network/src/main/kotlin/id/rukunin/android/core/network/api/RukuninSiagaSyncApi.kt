package id.rukunin.android.core.network.api

import id.rukunin.android.core.network.dto.SyncPullResponseDto
import id.rukunin.android.core.network.dto.SyncPushRequestDto
import id.rukunin.android.core.network.dto.SyncPushResponseDto
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query

interface RukuninSiagaSyncApi {
    @POST("siaga/sync/push")
    suspend fun pushSyncBatch(@Body body: SyncPushRequestDto): Response<SyncPushResponseDto>

    @GET("siaga/sync/pull")
    suspend fun pullSyncDelta(@Query("since") sinceIso: String? = null): Response<SyncPullResponseDto>
}
