package id.rukunin.android.feature.authentication

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.repository.AuthRepository
import id.rukunin.android.domain.usecase.DemoLoginUseCase
import id.rukunin.android.domain.usecase.LoginUseCase
import id.rukunin.android.domain.usecase.RegisterUseCase
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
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
    private val authRepository: AuthRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow(AuthUiState())
    val uiState: StateFlow<AuthUiState> = _uiState.asStateFlow()

    private val _effects = Channel<AuthUiEffect>(Channel.BUFFERED)
    val effects = _effects.receiveAsFlow()

    private var memberSearchJob: Job? = null

    fun onAction(action: AuthUiAction) {
        when (action) {
            is AuthUiAction.SwitchMode ->
                _uiState.update { it.copy(mode = action.mode, errorMessage = null) }
            is AuthUiAction.SwitchLoginMethod -> {
                _uiState.update { it.copy(loginMethod = action.method, errorMessage = null) }
                if (action.method == LoginMethod.MEMBER && _uiState.value.directoryTenants.isEmpty()) {
                    loadDirectoryTenants()
                }
            }
            AuthUiAction.LoadDirectoryTenants -> loadDirectoryTenants()
            is AuthUiAction.SelectTenant -> {
                _uiState.update {
                    it.copy(
                        selectedTenant = action.tenant,
                        selectedMember = null,
                        memberQuery = "",
                        directoryMembers = emptyList(),
                        directoryMembersTotal = 0,
                        errorMessage = null,
                    )
                }
                searchDirectoryMembers(action.tenant.id, "")
            }
            is AuthUiAction.UpdateMemberQuery -> {
                _uiState.update { it.copy(memberQuery = action.value, errorMessage = null) }
                val tenantId = _uiState.value.selectedTenant?.id ?: return
                searchDirectoryMembers(tenantId, action.value, debounceMs = 180L)
            }
            is AuthUiAction.SelectMember ->
                _uiState.update { it.copy(selectedMember = action.member, errorMessage = null) }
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

    private fun loadDirectoryTenants() {
        if (_uiState.value.isLoadingTenants) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingTenants = true) }
            when (val res = authRepository.getLoginDirectoryTenants()) {
                is AppResult.Success -> {
                    val list = res.data
                    val autoSelected = if (list.size == 1) list.first() else _uiState.value.selectedTenant
                    _uiState.update {
                        it.copy(
                            directoryTenants = list,
                            selectedTenant = autoSelected,
                            isLoadingTenants = false,
                            loginMethod = if (list.isEmpty()) LoginMethod.EMAIL else it.loginMethod,
                        )
                    }
                    if (autoSelected != null) {
                        searchDirectoryMembers(autoSelected.id, "")
                    }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isLoadingTenants = false) }
                }
            }
        }
    }

    private fun searchDirectoryMembers(tenantId: String, query: String, debounceMs: Long = 0L) {
        memberSearchJob?.cancel()
        memberSearchJob = viewModelScope.launch {
            if (debounceMs > 0L) delay(debounceMs)
            _uiState.update { it.copy(isLoadingMembers = true) }
            when (val res = authRepository.getLoginDirectoryMembers(tenantId, query)) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            directoryMembers = res.data.members,
                            directoryMembersTotal = res.data.total,
                            isLoadingMembers = false,
                        )
                    }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isLoadingMembers = false) }
                }
            }
        }
    }

    private fun submit() {
        val current = _uiState.value
        if (current.isLoading) return

        if (current.mode == AuthMode.LOGIN && current.loginMethod == LoginMethod.MEMBER) {
            val tenant = current.selectedTenant
            val member = current.selectedMember
            if (tenant == null) {
                _uiState.update { it.copy(errorMessage = "Silakan pilih lingkungan RT terlebih dahulu.") }
                return
            }
            if (member == null) {
                _uiState.update { it.copy(errorMessage = "Silakan pilih nama warga Anda dari daftar.") }
                return
            }
            if (current.password.isBlank()) {
                _uiState.update { it.copy(errorMessage = "Masukkan kata sandi Anda.") }
                return
            }
            viewModelScope.launch {
                _uiState.update { it.copy(isLoading = true, errorMessage = null) }
                handleAuthResult(authRepository.loginByMember(tenant.id, member.userId, current.password))
            }
            return
        }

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
