package id.rukunin.android.domain.repository

import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.InvitationPreview

interface AuthRepository {
    suspend fun hasStoredSession(): Boolean
    suspend fun login(email: String, password: String): AppResult<AuthSession>
    suspend fun register(email: String, password: String, fullName: String, phone: String?): AppResult<AuthSession>
    suspend fun demoLogin(role: String): AppResult<AuthSession>
    suspend fun fetchCurrentSession(): AppResult<AuthSession>
    suspend fun switchTenant(tenantId: String): AppResult<AuthSession>
    suspend fun validateInvitation(code: String): AppResult<InvitationPreview>
    suspend fun submitJoinRequest(
        code: String,
        fullName: String,
        phone: String?,
        requestedHouseCode: String?,
        note: String?,
        latitude: Double? = null,
        longitude: Double? = null,
    ): AppResult<AuthSession>
    suspend fun createTenant(
        name: String,
        address: String?,
        district: String?,
        city: String?,
        creatorPhone: String?,
        setupDefaults: Boolean = true,
    ): AppResult<AuthSession>
    suspend fun createDemoWorkspace(): AppResult<AuthSession>
    suspend fun logout()
}
