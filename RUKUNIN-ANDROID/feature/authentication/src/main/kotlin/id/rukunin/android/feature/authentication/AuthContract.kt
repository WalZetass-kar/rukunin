package id.rukunin.android.feature.authentication

import id.rukunin.android.domain.model.AuthSession

enum class AuthMode {
    LOGIN,
    REGISTER,
}

data class AuthUiState(
    val mode: AuthMode = AuthMode.LOGIN,
    val fullName: String = "",
    val email: String = "",
    val phone: String = "",
    val password: String = "",
    val passwordVisible: Boolean = false,
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
)

sealed interface AuthUiAction {
    data class SwitchMode(val mode: AuthMode) : AuthUiAction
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
