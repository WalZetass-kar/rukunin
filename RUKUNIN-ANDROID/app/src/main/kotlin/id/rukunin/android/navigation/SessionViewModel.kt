package id.rukunin.android.navigation

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.security.SessionVault
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.ConnectivitySnapshot
import id.rukunin.android.domain.repository.ConnectionArbiter
import id.rukunin.android.domain.repository.SiagaPttController
import id.rukunin.android.domain.usecase.LogoutUseCase
import id.rukunin.android.domain.usecase.RestoreSessionUseCase
import id.rukunin.android.domain.usecase.SwitchTenantUseCase
import id.rukunin.android.service.SiagaForegroundService
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

sealed interface RootDestinationState {
    data object Restoring : RootDestinationState
    data class RestoreError(val message: String) : RootDestinationState
    data object Unauthenticated : RootDestinationState
    data class NeedsOnboarding(val session: AuthSession) : RootDestinationState
    data class ActiveSession(val session: AuthSession) : RootDestinationState
}

@HiltViewModel
class SessionViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val restoreSessionUseCase: RestoreSessionUseCase,
    private val switchTenantUseCase: SwitchTenantUseCase,
    private val logoutUseCase: LogoutUseCase,
    private val siagaPttController: SiagaPttController,
    private val sessionVault: SessionVault,
    connectionArbiter: ConnectionArbiter,
) : ViewModel() {

    val connectivityFlow: StateFlow<ConnectivitySnapshot> = connectionArbiter.connectivityFlow

    val themeModeFlow: StateFlow<String> = sessionVault.themeModeFlow.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = SessionVault.THEME_SYSTEM,
    )

    fun setThemeMode(mode: String) {
        viewModelScope.launch {
            sessionVault.saveThemeMode(mode)
        }
    }

    fun toggleDarkLight(currentlyDark: Boolean) {
        val next = if (currentlyDark) {
            SessionVault.THEME_LIGHT
        } else {
            SessionVault.THEME_DARK
        }
        setThemeMode(next)
    }

    private val _state = MutableStateFlow<RootDestinationState>(RootDestinationState.Restoring)
    val state: StateFlow<RootDestinationState> = _state.asStateFlow()

    init {
        restore()
    }

    fun restore() {
        viewModelScope.launch {
            _state.value = RootDestinationState.Restoring
            when (val res = restoreSessionUseCase()) {
                is AppResult.Success -> applySession(res.data)
                is AppResult.Failure -> _state.value = RootDestinationState.RestoreError(res.error.message)
            }
        }
    }

    fun onSessionAuthenticated(session: AuthSession) {
        applySession(session)
    }

    fun switchTenant(tenantId: String) {
        viewModelScope.launch {
            when (val res = switchTenantUseCase(tenantId)) {
                is AppResult.Success -> applySession(res.data)
                is AppResult.Failure -> Unit
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            SiagaForegroundService.stopAll(context)
            siagaPttController.disconnectRealtime()
            logoutUseCase()
            _state.value = RootDestinationState.Unauthenticated
        }
    }

    private fun applySession(session: AuthSession?) {
        _state.value = when {
            session == null -> RootDestinationState.Unauthenticated
            session.activeMembership == null -> RootDestinationState.NeedsOnboarding(session)
            else -> {
                SiagaForegroundService.startStandby(context)
                viewModelScope.launch { siagaPttController.connectRealtime() }
                RootDestinationState.ActiveSession(session)
            }
        }
    }
}
