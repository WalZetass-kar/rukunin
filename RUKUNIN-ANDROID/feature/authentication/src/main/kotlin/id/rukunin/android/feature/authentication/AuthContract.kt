package id.rukunin.android.feature.authentication

import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.LoginDirectoryMember
import id.rukunin.android.domain.model.LoginDirectoryTenant

enum class AuthMode {
    LOGIN,
    REGISTER,
}

enum class LoginMethod {
    MEMBER,
    EMAIL,
}

data class AuthUiState(
    val mode: AuthMode = AuthMode.LOGIN,
    val loginMethod: LoginMethod = LoginMethod.MEMBER,
    val fullName: String = "",
    val email: String = "",
    val phone: String = "",
    val password: String = "",
    val passwordVisible: Boolean = false,
    val directoryTenants: List<LoginDirectoryTenant> = emptyList(),
    val isLoadingTenants: Boolean = false,
    val selectedTenant: LoginDirectoryTenant? = null,
    val memberQuery: String = "",
    val directoryMembers: List<LoginDirectoryMember> = emptyList(),
    val directoryMembersTotal: Int = 0,
    val isLoadingMembers: Boolean = false,
    val selectedMember: LoginDirectoryMember? = null,
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
)

sealed interface AuthUiAction {
    data class SwitchMode(val mode: AuthMode) : AuthUiAction
    data class SwitchLoginMethod(val method: LoginMethod) : AuthUiAction
    data object LoadDirectoryTenants : AuthUiAction
    data class SelectTenant(val tenant: LoginDirectoryTenant) : AuthUiAction
    data class UpdateMemberQuery(val value: String) : AuthUiAction
    data class SelectMember(val member: LoginDirectoryMember?) : AuthUiAction
    data class UpdateFullName(val value: String) : AuthUiAction
    data class UpdateEmail(val value: String) : AuthUiAction
    data class UpdatePhone(val value: String) : AuthUiAction
    data class UpdatePassword(val value: String) : AuthUiAction
    data object TogglePasswordVisibility : AuthUiAction
    data object Submit : AuthUiAction
    data class DemoLogin(val role: String) : AuthUiAction
    data object DismissError : AuthUiAction
}

sealed interface AuthUiEffect {
    data class Authenticated(val session: AuthSession) : AuthUiEffect
}
