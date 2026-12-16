package id.rukunin.android.core.network.api

import id.rukunin.android.core.network.dto.AuthMeResponseDto
import id.rukunin.android.core.network.dto.AuthTokenResponseDto
import id.rukunin.android.core.network.dto.CreateTenantRequestDto
import id.rukunin.android.core.network.dto.CreateTenantResponseDto
import id.rukunin.android.core.network.dto.DemoLoginRequestDto
import id.rukunin.android.core.network.dto.LoginRequestDto
import id.rukunin.android.core.network.dto.RegisterRequestDto
import id.rukunin.android.core.network.dto.SubmitJoinRequestDto
import id.rukunin.android.core.network.dto.ValidateInvitationRequestDto
import id.rukunin.android.core.network.dto.ValidateInvitationResponseDto
import kotlinx.serialization.json.JsonObject
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST

interface RukuninAuthApi {
    @POST("auth/login")
    suspend fun login(@Body body: LoginRequestDto): Response<AuthTokenResponseDto>

    @POST("auth/register")
    suspend fun register(@Body body: RegisterRequestDto): Response<AuthTokenResponseDto>

    @POST("auth/demo-login")
    suspend fun demoLogin(@Body body: DemoLoginRequestDto): Response<AuthTokenResponseDto>

    @GET("auth/me")
    suspend fun getMe(): Response<AuthMeResponseDto>

    @POST("invitations/validate")
    suspend fun validateInvitation(@Body body: ValidateInvitationRequestDto): Response<ValidateInvitationResponseDto>

    @POST("join-requests")
    suspend fun submitJoinRequest(@Body body: SubmitJoinRequestDto): Response<JsonObject>

    @POST("tenants")
    suspend fun createTenant(@Body body: CreateTenantRequestDto): Response<CreateTenantResponseDto>

    @POST("tenants/demo")
    suspend fun createDemoWorkspace(): Response<JsonObject>
}
