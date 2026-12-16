package id.rukunin.android.feature.authentication

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.usecase.DemoLoginUseCase
import id.rukunin.android.domain.usecase.LoginUseCase
import id.rukunin.android.domain.usecase.RegisterUseCase
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

@HiltViewModel
class AuthViewModel @Inject constructor(
    private val loginUseCase: LoginUseCase,
    private val registerUseCase: RegisterUseCase,
    private val demoLoginUseCase: DemoLoginUseCase,
) : ViewModel() {

    private val _uiState = MutableStateFlow(AuthUiState())
    val uiState: StateFlow<AuthUiState> = _uiState.asStateFlow()

    private val _effects = Channel<AuthUiEffect>(Channel.BUFFERED)
    val effects = _effects.receiveAsFlow()

    fun onAction(action: AuthUiAction) {
        when (action) {
            is AuthUiAction.SwitchMode ->
                _uiState.update { it.copy(mode = action.mode, errorMessage = null) }
            is AuthUiAction.UpdateFullName ->
                _uiState.update { it.copy(fullName = action.value, errorMessage = null) }
            is AuthUiAction.UpdateEmail ->
                _uiState.update { it.copy(email = action.value, errorMessage = null) }
            is AuthUiAction.UpdatePhone ->
                _uiState.update { it.copy(phone = action.value, errorMessage = null) }
            is AuthUiAction.UpdatePassword ->
                _uiState.update { it.copy(password = action.value, errorMessage = null) }
            AuthUiAction.TogglePasswordVisibility ->
                _uiState.update { it.copy(passwordVisible = !it.passwordVisible) }
            AuthUiAction.DismissError ->
                _uiState.update { it.copy(errorMessage = null) }
            AuthUiAction.Submit -> submit()
            is AuthUiAction.DemoLogin -> runDemoLogin(action.role)
        }
    }

    private fun submit() {
        val current = _uiState.value
        if (current.isLoading) return

        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            val result: AppResult<AuthSession> = when (current.mode) {
                AuthMode.LOGIN -> loginUseCase(current.email, current.password)
                AuthMode.REGISTER -> registerUseCase(
                    fullName = current.fullName,
                    email = current.email,
                    phone = current.phone,
                    password = current.password,
                )
            }
            handleAuthResult(result)
        }
    }

    private fun runDemoLogin(role: String) {
        if (_uiState.value.isLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            handleAuthResult(demoLoginUseCase(role))
        }
    }

    private suspend fun handleAuthResult(result: AppResult<AuthSession>) {
        when (result) {
            is AppResult.Success -> {
                _uiState.update { it.copy(isLoading = false, errorMessage = null) }
                _effects.send(AuthUiEffect.Authenticated(result.data))
            }
            is AppResult.Failure -> {
                _uiState.update { it.copy(isLoading = false, errorMessage = result.error.message) }
            }
        }
    }
}
