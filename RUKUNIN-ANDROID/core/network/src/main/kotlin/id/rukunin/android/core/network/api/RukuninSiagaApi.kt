package id.rukunin.android.core.network.api

import id.rukunin.android.core.network.dto.AckSosRequestDto
import id.rukunin.android.core.network.dto.GroupLocationsResponseDto
import id.rukunin.android.core.network.dto.GroupMembersResponseDto
import id.rukunin.android.core.network.dto.GroupMessagesResponseDto
import id.rukunin.android.core.network.dto.LocationUpdateRequestDto
import id.rukunin.android.core.network.dto.RegisterDeviceRequestDto
import id.rukunin.android.core.network.dto.RegisterDeviceResponseDto
import id.rukunin.android.core.network.dto.ResolveSosRequestDto
import id.rukunin.android.core.network.dto.RondaAssignRequestDto
import id.rukunin.android.core.network.dto.RondaRemindResponseDto
import id.rukunin.android.core.network.dto.RondaScheduleResponseDto
import id.rukunin.android.core.network.dto.SendMessageRequestDto
import id.rukunin.android.core.network.dto.SendMessageResponseDto
import id.rukunin.android.core.network.dto.SiagaBootstrapResponseDto
import id.rukunin.android.core.network.dto.SingleChannelResponseDto
import id.rukunin.android.core.network.dto.SingleSosResponseDto
import id.rukunin.android.core.network.dto.SosAlertsListResponseDto
import id.rukunin.android.core.network.dto.StartLocationShareRequestDto
import id.rukunin.android.core.network.dto.StartLocationShareResponseDto
import id.rukunin.android.core.network.dto.TriggerSosRequestDto
import id.rukunin.android.core.network.dto.UpdateChannelModeRequestDto
import id.rukunin.android.core.network.dto.UpdateSafetyStatusRequestDto
import kotlinx.serialization.json.JsonObject
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path

interface RukuninSiagaApi {
    @GET("siaga/bootstrap")
    suspend fun getBootstrap(): Response<SiagaBootstrapResponseDto>

    @POST("siaga/devices/register")
    suspend fun registerDevice(@Body body: RegisterDeviceRequestDto): Response<RegisterDeviceResponseDto>

    @GET("siaga/groups/{id}/members")
    suspend fun getGroupMembers(@Path("id") groupId: String): Response<GroupMembersResponseDto>

    @PATCH("siaga/channels/{id}")
    suspend fun updateChannelMode(
        @Path("id") channelId: String,
        @Body body: UpdateChannelModeRequestDto,
    ): Response<SingleChannelResponseDto>

    @GET("siaga/groups/{id}/messages")
    suspend fun getGroupMessages(@Path("id") groupId: String): Response<GroupMessagesResponseDto>

    @POST("siaga/groups/{id}/messages")
    suspend fun sendGroupMessage(
        @Path("id") groupId: String,
        @Body body: SendMessageRequestDto,
    ): Response<SendMessageResponseDto>

    @GET("siaga/sos")
    suspend fun getSosAlerts(): Response<SosAlertsListResponseDto>

    @POST("siaga/sos")
    suspend fun triggerSos(@Body body: TriggerSosRequestDto): Response<SingleSosResponseDto>

    @POST("siaga/sos/{id}/ack")
    suspend fun ackSos(
        @Path("id") sosId: String,
        @Body body: AckSosRequestDto,
    ): Response<JsonObject>

    @POST("siaga/sos/{id}/escalate")
    suspend fun escalateSos(@Path("id") sosId: String): Response<JsonObject>

    @POST("siaga/sos/{id}/resolve")
    suspend fun resolveSos(
        @Path("id") sosId: String,
        @Body body: ResolveSosRequestDto,
    ): Response<JsonObject>

    @POST("siaga/location/share")
    suspend fun startLocationShare(@Body body: StartLocationShareRequestDto): Response<StartLocationShareResponseDto>

    @DELETE("siaga/location/share/{id}")
    suspend fun stopLocationShare(@Path("id") shareId: String): Response<JsonObject>

    @POST("siaga/location/updates")
    suspend fun pushLocationUpdate(@Body body: LocationUpdateRequestDto): Response<JsonObject>

    @GET("siaga/groups/{id}/locations")
    suspend fun getGroupLocations(@Path("id") groupId: String): Response<GroupLocationsResponseDto>

    @PUT("siaga/status/me")
    suspend fun updateSafetyStatus(@Body body: UpdateSafetyStatusRequestDto): Response<JsonObject>

    @GET("ronda/schedule")
    suspend fun getRondaSchedule(): Response<RondaScheduleResponseDto>

    @POST("ronda/assign")
    suspend fun assignRonda(@Body body: RondaAssignRequestDto): Response<JsonObject>

    @DELETE("ronda/assign/{id}")
    suspend fun removeRondaAssignment(@Path("id") assignmentId: String): Response<JsonObject>

    @POST("ronda/auto-generate")
    suspend fun autoGenerateRonda(): Response<JsonObject>

    @POST("ronda/remind")
    suspend fun remindRonda(): Response<RondaRemindResponseDto>
}
