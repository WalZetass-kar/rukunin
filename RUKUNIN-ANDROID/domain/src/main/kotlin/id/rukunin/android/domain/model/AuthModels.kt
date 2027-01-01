package id.rukunin.android.domain.model

enum class UserRole(val wireValue: String, val labelId: String) {
    RT_CHAIR("rt_chair", "Ketua RT"),
    TREASURER("treasurer", "Bendahara"),
    STAFF("staff", "Pengurus / Petugas"),
    RESIDENT("resident", "Warga"),
    UNKNOWN("unknown", "Anggota");

    val isManagement: Boolean
        get() = this == RT_CHAIR || this == TREASURER || this == STAFF

    companion object {
        fun fromWire(raw: String): UserRole =
            entries.firstOrNull { it.wireValue == raw.lowercase() } ?: UNKNOWN
    }
}

data class UserProfile(
    val id: String,
    val uid: String,
    val email: String,
    val fullName: String,
    val phone: String?,
)

data class TenantMembership(
    val membershipId: String,
    val tenantId: String,
    val role: UserRole,
    val status: String,
    val tenantName: String,
    val tenantCode: String,
    val address: String?,
    val district: String?,
    val city: String?,
    val qrisLabel: String?,
    val bankAccountInfo: String?,
    val logoUrl: String? = null,
)

data class LinkedResident(
    val id: String,
    val householdId: String,
    val fullName: String,
    val houseCode: String,
    val addressDetail: String?,
    val relationship: String?,
    val isPrimaryPayer: Boolean,
    val latitude: Double? = null,
    val longitude: Double? = null,
)

data class PendingJoinRequest(
    val id: String,
    val tenantName: String,
    val requestedHouseCode: String?,
    val status: String,
    val createdAt: String,
)

data class PendingTenant(
    val tenantId: String,
    val tenantName: String,
    val tenantCode: String,
    val status: String,
    val reviewNote: String?,
)

data class AuthSession(
    val user: UserProfile,
    val memberships: List<TenantMembership>,
    val activeMembership: TenantMembership?,
    val linkedResident: LinkedResident?,
    val pendingJoinRequests: List<PendingJoinRequest>,
    val pendingTenants: List<PendingTenant> = emptyList(),
    val isDemoReadOnly: Boolean = false,
)

data class InvitationPreview(
    val id: String,
    val inviteCode: String,
    val purpose: String,
    val assignedRole: UserRole,
    val tenantName: String,
    val district: String?,
    val city: String?,
)

data class LoginDirectoryTenant(
    val id: String,
    val name: String,
    val district: String?,
    val city: String?,
)

data class LoginDirectoryMember(
    val userId: String,
    val fullName: String,
    val houseCode: String?,
)

data class LoginDirectoryMemberPage(
    val total: Int,
    val members: List<LoginDirectoryMember>,
)
