package id.rukunin.android.data.authentication

import id.rukunin.android.core.common.AppError
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.common.map
import id.rukunin.android.core.database.dao.CoreCacheDao
import id.rukunin.android.core.database.entity.CachedUser
import id.rukunin.android.core.network.ApiCallExecutor
import id.rukunin.android.core.network.api.RukuninAuthApi
import id.rukunin.android.core.network.dto.AuthMeResponseDto
import id.rukunin.android.core.network.dto.ChangePasswordRequestDto
import id.rukunin.android.core.network.dto.CreateTenantRequestDto
import id.rukunin.android.core.network.dto.DemoLoginRequestDto
import id.rukunin.android.core.network.dto.InvitationPreviewDto
import id.rukunin.android.core.network.dto.LoginByMemberRequestDto
import id.rukunin.android.core.network.dto.LoginRequestDto
import id.rukunin.android.core.network.dto.MembershipDto
import id.rukunin.android.core.network.dto.RegisterRequestDto
import id.rukunin.android.core.network.dto.SubmitJoinRequestDto
import id.rukunin.android.core.network.dto.ValidateInvitationRequestDto
import id.rukunin.android.core.security.SessionVault
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.InvitationPreview
import id.rukunin.android.domain.model.LinkedResident
import id.rukunin.android.domain.model.LoginDirectoryMember
import id.rukunin.android.domain.model.LoginDirectoryMemberPage
import id.rukunin.android.domain.model.LoginDirectoryTenant
import id.rukunin.android.domain.model.PendingJoinRequest
import id.rukunin.android.domain.model.PendingTenant
import id.rukunin.android.domain.model.TenantMembership
import id.rukunin.android.domain.model.UserProfile
import id.rukunin.android.domain.model.UserRole
import id.rukunin.android.domain.repository.AuthRepository
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthRepositoryImpl @Inject constructor(
    private val authApi: RukuninAuthApi,
    private val executor: ApiCallExecutor,
    private val sessionVault: SessionVault,
    private val coreCacheDao: CoreCacheDao,
) : AuthRepository {

    override suspend fun hasStoredSession(): Boolean =
        !sessionVault.readAuthToken().isNullOrBlank()

    override suspend fun login(email: String, password: String): AppResult<AuthSession> {
        val tokenRes = executor.execute { authApi.login(LoginRequestDto(email, password)) }
        return when (tokenRes) {
            is AppResult.Success -> {
                sessionVault.saveAuthToken(tokenRes.data.token)
                fetchCurrentSession()
            }
            is AppResult.Failure -> tokenRes
        }
    }

    override suspend fun loginByMember(tenantId: String, userId: String, password: String): AppResult<AuthSession> {
        val tokenRes = executor.execute {
            authApi.loginByMember(LoginByMemberRequestDto(tenantId = tenantId, userId = userId, password = password))
        }
        return when (tokenRes) {
            is AppResult.Success -> {
                sessionVault.saveAuthToken(tokenRes.data.token)
                sessionVault.saveActiveTenantId(tenantId)
                fetchCurrentSession()
            }
            is AppResult.Failure -> tokenRes
        }
    }

    override suspend fun getLoginDirectoryTenants(): AppResult<List<LoginDirectoryTenant>> =
        executor.execute { authApi.getLoginDirectoryTenants() }.map { resp ->
            resp.tenants.map {
                LoginDirectoryTenant(
                    id = it.id,
                    name = it.name,
                    district = it.district,
                    city = it.city,
                )
            }
        }

    override suspend fun getLoginDirectoryMembers(
        tenantId: String,
        query: String,
    ): AppResult<LoginDirectoryMemberPage> =
        executor.execute {
            authApi.getLoginDirectoryMembers(tenantId = tenantId, query = query.trim().ifEmpty { null })
        }.map { resp ->
            LoginDirectoryMemberPage(
                total = resp.total,
                members = resp.members.map {
                    LoginDirectoryMember(
                        userId = it.userId,
                        fullName = it.fullName,
                        houseCode = it.houseCode,
                    )
                },
            )
        }

    override suspend fun changePassword(currentPassword: String, newPassword: String): AppResult<String> =
        executor.execute {
            authApi.changePassword(ChangePasswordRequestDto(currentPassword, newPassword))
        }.map { it.message }

    override suspend fun register(
        email: String,
        password: String,
        fullName: String,
        phone: String?,
    ): AppResult<AuthSession> {
        val res = executor.execute {
            authApi.register(RegisterRequestDto(email, password, fullName, phone))
        }
        return when (res) {
            is AppResult.Success -> {
                sessionVault.saveAuthToken(res.data.token)
                sessionVault.saveActiveTenantId(null)
                fetchCurrentSession()
            }
            is AppResult.Failure -> res
        }
    }

    override suspend fun demoLogin(role: String): AppResult<AuthSession> {
        val res = executor.execute { authApi.demoLogin(DemoLoginRequestDto(role)) }
        return when (res) {
            is AppResult.Success -> {
                sessionVault.saveAuthToken(res.data.token)
                sessionVault.saveActiveTenantId(null)
                fetchCurrentSession()
            }
            is AppResult.Failure -> res
        }
    }

    override suspend fun fetchCurrentSession(): AppResult<AuthSession> {
        return when (val meRes = executor.execute { authApi.getMe() }) {
            is AppResult.Success -> {
                val mapped = meRes.data.toDomain()
                val active = mapped.activeMembership
                sessionVault.saveActiveTenantId(active?.tenantId)
                if (active != null) {
                    coreCacheDao.upsertUser(
                        CachedUser(
                            userId = mapped.user.id,
                            tenantId = active.tenantId,
                            membershipId = active.membershipId,
                            role = active.role.wireValue,
                            tenantName = active.tenantName,
                            tenantCode = active.tenantCode,
                            fullName = mapped.user.fullName,
                            email = mapped.user.email,
                            phone = mapped.user.phone,
                            qrisLabel = active.qrisLabel,
                            bankAccountInfo = active.bankAccountInfo,
                            syncedAtEpochMs = System.currentTimeMillis(),
                        ),
                    )
                }
                AppResult.Success(mapped)
            }
            is AppResult.Failure -> {
                if (meRes.error is AppError.NetworkUnavailable) {
                    val lastTenantId = sessionVault.readActiveTenantIdBlocking()
                    if (!lastTenantId.isNullOrBlank()) {
                        val cachedUser = coreCacheDao.getCachedUser(lastTenantId)
                        if (cachedUser != null) {
                            val membership = TenantMembership(
                                membershipId = cachedUser.membershipId,
                                tenantId = cachedUser.tenantId,
                                role = UserRole.fromWire(cachedUser.role),
                                status = "active",
                                tenantName = cachedUser.tenantName,
                                tenantCode = cachedUser.tenantCode,
                                address = null,
                                district = null,
                                city = null,
                                qrisLabel = cachedUser.qrisLabel,
                                bankAccountInfo = cachedUser.bankAccountInfo,
                            )
                            return AppResult.Success(
                                AuthSession(
                                    user = UserProfile(
                                        id = cachedUser.userId,
                                        uid = "",
                                        email = cachedUser.email,
                                        fullName = cachedUser.fullName,
                                        phone = cachedUser.phone,
                                    ),
                                    memberships = listOf(membership),
                                    activeMembership = membership,
                                    linkedResident = null,
                                    pendingJoinRequests = emptyList(),
                                ),
                            )
                        }
                    }
                }
                meRes
            }
        }
    }

    override suspend fun switchTenant(tenantId: String): AppResult<AuthSession> {
        sessionVault.saveActiveTenantId(tenantId)
        return fetchCurrentSession()
    }

    override suspend fun validateInvitation(code: String): AppResult<InvitationPreview> {
        return when (val res = executor.execute { authApi.validateInvitation(ValidateInvitationRequestDto(code)) }) {
            is AppResult.Success -> AppResult.Success(res.data.invitation.toDomain())
            is AppResult.Failure -> res
        }
    }

    override suspend fun submitJoinRequest(
        code: String,
        fullName: String,
        phone: String?,
        requestedHouseCode: String?,
        note: String?,
        latitude: Double?,
        longitude: Double?,
    ): AppResult<AuthSession> {
        val res = executor.execute {
            authApi.submitJoinRequest(
                SubmitJoinRequestDto(
                    code = code,
                    fullName = fullName,
                    phone = phone,
                    requestedHouseCode = requestedHouseCode,
                    note = note,
                    latitude = latitude,
                    longitude = longitude,
                ),
            )
        }
        return when (res) {
            is AppResult.Success -> fetchCurrentSession()
            is AppResult.Failure -> res
        }
    }

    override suspend fun createTenant(
        name: String,
        address: String?,
        district: String?,
        city: String?,
        creatorPhone: String?,
        setupDefaults: Boolean,
    ): AppResult<AuthSession> {
        val res = executor.execute {
            authApi.createTenant(
                CreateTenantRequestDto(
                    name = name,
                    address = address,
                    district = district,
                    city = city,
                    creatorPhone = creatorPhone,
                    setupDefaults = setupDefaults,
                ),
            )
        }
        return when (res) {
            is AppResult.Success -> {
                sessionVault.saveActiveTenantId(res.data.tenant.id)
                fetchCurrentSession()
            }
            is AppResult.Failure -> res
        }
    }

    override suspend fun createDemoWorkspace(): AppResult<AuthSession> {
        val res = executor.execute { authApi.createDemoWorkspace() }
        return when (res) {
            is AppResult.Success -> {
                sessionVault.saveActiveTenantId(null)
                fetchCurrentSession()
            }
            is AppResult.Failure -> res
        }
    }

    override suspend fun logout() {
        sessionVault.clearSession()
    }
}

private fun MembershipDto.toDomain(): TenantMembership = TenantMembership(
    membershipId = membershipId,
    tenantId = tenantId,
    role = UserRole.fromWire(role),
    status = status,
    tenantName = tenantName,
    tenantCode = tenantCode,
    address = address,
    district = district,
    city = city,
    qrisLabel = qrisLabel,
    bankAccountInfo = bankAccountInfo,
    logoUrl = logoUrl,
)

private fun AuthMeResponseDto.toDomain(): AuthSession = AuthSession(
    user = UserProfile(
        id = user.id,
        uid = user.uid,
        email = user.email,
        fullName = user.fullName,
        phone = user.phone,
    ),
    memberships = memberships.map { it.toDomain() },
    activeMembership = activeMembership?.toDomain(),
    linkedResident = linkedResident?.let {
        LinkedResident(
            id = it.id,
            householdId = it.householdId,
            fullName = it.fullName,
            houseCode = it.houseCode,
            addressDetail = it.addressDetail,
            relationship = it.relationship,
            isPrimaryPayer = it.isPrimaryPayer,
            latitude = it.latitude?.toDoubleOrNull(),
            longitude = it.longitude?.toDoubleOrNull(),
        )
    },
    pendingJoinRequests = pendingJoinRequests.map {
        PendingJoinRequest(
            id = it.id,
            tenantName = it.tenantName,
            requestedHouseCode = it.requestedHouseCode,
            status = it.status,
            createdAt = it.createdAt,
        )
    },
    pendingTenants = pendingTenants.map {
        PendingTenant(
            tenantId = it.tenantId,
            tenantName = it.tenantName,
            tenantCode = it.tenantCode,
            status = it.status,
            reviewNote = it.reviewNote,
        )
    },
    isDemoReadOnly = isDemoReadOnly,
)

private fun InvitationPreviewDto.toDomain(): InvitationPreview = InvitationPreview(
    id = id,
    inviteCode = inviteCode,
    purpose = purpose,
    assignedRole = UserRole.fromWire(assignedRole),
    tenantName = tenantName,
    district = district,
    city = city,
)
