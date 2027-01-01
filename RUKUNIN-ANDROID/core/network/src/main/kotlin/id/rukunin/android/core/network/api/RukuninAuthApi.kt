package id.rukunin.android.core.network.api

import id.rukunin.android.core.network.dto.AuthMeResponseDto
import id.rukunin.android.core.network.dto.AuthTokenResponseDto
import id.rukunin.android.core.network.dto.ChangePasswordRequestDto
import id.rukunin.android.core.network.dto.ChangePasswordResponseDto
import id.rukunin.android.core.network.dto.CreateTenantRequestDto
import id.rukunin.android.core.network.dto.CreateTenantResponseDto
import id.rukunin.android.core.network.dto.DemoLoginRequestDto
import id.rukunin.android.core.network.dto.LoginByMemberRequestDto
import id.rukunin.android.core.network.dto.LoginDirectoryMembersResponseDto
import id.rukunin.android.core.network.dto.LoginDirectoryTenantsResponseDto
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
import retrofit2.http.Path
import retrofit2.http.Query

interface RukuninAuthApi {
    @POST("auth/login")
    suspend fun login(@Body body: LoginRequestDto): Response<AuthTokenResponseDto>

    @POST("auth/login-by-member")
    suspend fun loginByMember(@Body body: LoginByMemberRequestDto): Response<AuthTokenResponseDto>

    @POST("auth/change-password")
    suspend fun changePassword(@Body body: ChangePasswordRequestDto): Response<ChangePasswordResponseDto>

    @GET("public/login-directory/tenants")
    suspend fun getLoginDirectoryTenants(): Response<LoginDirectoryTenantsResponseDto>

    @GET("public/login-directory/tenants/{tenantId}/members")
    suspend fun getLoginDirectoryMembers(
        @Path("tenantId") tenantId: String,
        @Query("q") query: String? = null,
    ): Response<LoginDirectoryMembersResponseDto>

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
