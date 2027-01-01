package id.rukunin.android.core.network.dto

import kotlinx.serialization.Serializable

@Serializable
data class ApiErrorEnvelopeDto(
    val error: ApiErrorDetailDto? = null,
)

@Serializable
data class ApiErrorDetailDto(
    val code: String = "UNKNOWN",
    val message: String = "Terjadi kesalahan pada server.",
)

@Serializable
data class LoginRequestDto(
    val email: String,
    val password: String,
)

@Serializable
data class LoginByMemberRequestDto(
    val tenantId: String,
    val userId: String,
    val password: String,
)

@Serializable
data class ChangePasswordRequestDto(
    val currentPassword: String,
    val newPassword: String,
)

@Serializable
data class ChangePasswordResponseDto(
    val ok: Boolean = true,
    val message: String = "Kata sandi berhasil diperbarui.",
)

@Serializable
data class LoginDirectoryTenantDto(
    val id: String,
    val name: String,
    val district: String? = null,
    val city: String? = null,
)

@Serializable
data class LoginDirectoryTenantsResponseDto(
    val tenants: List<LoginDirectoryTenantDto> = emptyList(),
)

@Serializable
data class LoginDirectoryMemberDto(
    val userId: String,
    val fullName: String,
    val houseCode: String? = null,
)

@Serializable
data class LoginDirectoryMembersResponseDto(
    val total: Int = 0,
    val members: List<LoginDirectoryMemberDto> = emptyList(),
)

@Serializable
data class RegisterRequestDto(
    val email: String,
    val password: String,
    val fullName: String,
    val phone: String? = null,
)

@Serializable
data class DemoLoginRequestDto(
    val role: String,
)

@Serializable
data class UserDto(
    val id: String,
    val uid: String = "",
    val email: String = "",
    val fullName: String = "",
    val phone: String? = null,
    val isActive: Boolean = true,
)

@Serializable
data class AuthTokenResponseDto(
    val token: String,
    val user: UserDto,
)

@Serializable
data class MembershipDto(
    val membershipId: String,
    val tenantId: String,
    val role: String,
    val status: String,
    val joinedAt: String = "",
    val tenantName: String = "",
    val tenantCode: String = "",
    val address: String? = null,
    val district: String? = null,
    val city: String? = null,
    val allowPartialPayments: Boolean = true,
    val expenseApprovalThreshold: String = "500000.00",
    val qrisImageUrl: String? = null,
    val qrisLabel: String? = null,
    val bankAccountInfo: String? = null,
    val logoUrl: String? = null,
)

@Serializable
data class LinkedResidentDto(
    val id: String,
    val householdId: String,
    val fullName: String,
    val phone: String? = null,
    val relationship: String? = null,
    val isPrimaryPayer: Boolean = false,
    val houseCode: String = "",
    val addressDetail: String? = null,
    val latitude: String? = null,
    val longitude: String? = null,
)

@Serializable
data class PendingJoinRequestDto(
    val id: String,
    val tenantName: String,
    val requestedHouseCode: String? = null,
    val status: String,
    val createdAt: String = "",
)

@Serializable
data class PendingTenantDto(
    val tenantId: String,
    val tenantName: String,
    val tenantCode: String = "",
    val status: String,
    val reviewNote: String? = null,
)

@Serializable
data class AuthMeResponseDto(
    val user: UserDto,
    val isDemoReadOnly: Boolean = false,
    val memberships: List<MembershipDto> = emptyList(),
    val activeMembership: MembershipDto? = null,
    val linkedResident: LinkedResidentDto? = null,
    val pendingJoinRequests: List<PendingJoinRequestDto> = emptyList(),
    val pendingTenants: List<PendingTenantDto> = emptyList(),
)

@Serializable
data class ValidateInvitationRequestDto(
    val code: String,
)

@Serializable
data class InvitationPreviewDto(
    val id: String,
    val inviteCode: String,
    val purpose: String,
    val assignedRole: String,
    val tenantName: String,
    val district: String? = null,
    val city: String? = null,
)

@Serializable
data class ValidateInvitationResponseDto(
    val invitation: InvitationPreviewDto,
)

@Serializable
data class SubmitJoinRequestDto(
    val code: String,
    val fullName: String,
    val phone: String? = null,
    val requestedHouseCode: String? = null,
    val note: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

@Serializable
data class CreateTenantRequestDto(
    val name: String,
    val address: String? = null,
    val district: String? = null,
    val city: String? = null,
    val creatorPhone: String? = null,
    val setupDefaults: Boolean = true,
)

@Serializable
data class CreatedTenantDto(
    val id: String,
    val name: String,
    val tenantCode: String,
)

@Serializable
data class CreateTenantResponseDto(
    val tenant: CreatedTenantDto,
)
