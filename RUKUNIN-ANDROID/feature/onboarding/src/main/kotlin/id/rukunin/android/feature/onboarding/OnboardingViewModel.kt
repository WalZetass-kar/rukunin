package id.rukunin.android.feature.onboarding

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.location.LocationTracker
import id.rukunin.android.domain.model.AuthSession
import id.rukunin.android.domain.model.InvitationPreview
import id.rukunin.android.domain.usecase.CreateDemoWorkspaceUseCase
import id.rukunin.android.domain.usecase.CreateTenantUseCase
import id.rukunin.android.domain.usecase.LogoutUseCase
import id.rukunin.android.domain.usecase.SubmitJoinRequestUseCase
import id.rukunin.android.domain.usecase.ValidateInvitationUseCase
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class OnboardingTab {
    CREATE_RT,
    JOIN_INVITE,
}

data class OnboardingUiState(
    val tab: OnboardingTab = OnboardingTab.CREATE_RT,
    val inviteCode: String = "",
    val validatedInvitation: InvitationPreview? = null,
    val joinFullName: String = "",
    val joinPhone: String = "",
    val requestedHouseCode: String = "",
    val joinNote: String = "",
    val joinLatitude: Double? = null,
    val joinLongitude: Double? = null,
    val isLocatingHouse: Boolean = false,
    val rtName: String = "",
    val rtAddress: String = "",
    val rtDistrict: String = "",
    val rtCity: String = "",
    val creatorPhone: String = "",
    val setupDefaults: Boolean = true,
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val infoMessage: String? = null,
)

sealed interface OnboardingUiEffect {
    data class SessionUpdated(val session: AuthSession) : OnboardingUiEffect
    data object LoggedOut : OnboardingUiEffect
}

@HiltViewModel
class OnboardingViewModel @Inject constructor(
    private val validateInvitationUseCase: ValidateInvitationUseCase,
    private val submitJoinRequestUseCase: SubmitJoinRequestUseCase,
    private val createTenantUseCase: CreateTenantUseCase,
    private val createDemoWorkspaceUseCase: CreateDemoWorkspaceUseCase,
    private val restoreSessionUseCase: id.rukunin.android.domain.usecase.RestoreSessionUseCase,
    private val logoutUseCase: LogoutUseCase,
    private val locationTracker: LocationTracker,
) : ViewModel() {

    private val _uiState = MutableStateFlow(OnboardingUiState())
    val uiState: StateFlow<OnboardingUiState> = _uiState.asStateFlow()

    private val _effects = Channel<OnboardingUiEffect>(Channel.BUFFERED)
    val effects = _effects.receiveAsFlow()

    fun prefillUser(fullName: String, phone: String?) {
        _uiState.update { state ->
            if (state.joinFullName.isBlank()) {
                state.copy(joinFullName = fullName, joinPhone = phone.orEmpty(), creatorPhone = phone.orEmpty())
            } else {
                state
            }
        }
    }

    fun switchTab(tab: OnboardingTab) =
        _uiState.update { it.copy(tab = tab, errorMessage = null, infoMessage = null) }

    fun updateInviteCode(v: String) =
        _uiState.update { it.copy(inviteCode = v, validatedInvitation = null, errorMessage = null) }

    fun updateJoinFullName(v: String) = _uiState.update { it.copy(joinFullName = v, errorMessage = null) }
    fun updateJoinPhone(v: String) = _uiState.update { it.copy(joinPhone = v, errorMessage = null) }
    fun updateHouseCode(v: String) = _uiState.update { it.copy(requestedHouseCode = v, errorMessage = null) }
    fun updateJoinNote(v: String) = _uiState.update { it.copy(joinNote = v, errorMessage = null) }
    fun clearJoinHouseLocation() = _uiState.update { it.copy(joinLatitude = null, joinLongitude = null) }

    fun captureJoinHouseLocation() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLocatingHouse = true, errorMessage = null) }
            val snap = locationTracker.captureOneShot(timeoutMs = 8_000L)
            if (snap.latitude != null && snap.longitude != null) {
                _uiState.update {
                    it.copy(
                        isLocatingHouse = false,
                        joinLatitude = snap.latitude,
                        joinLongitude = snap.longitude,
                        infoMessage = "Titik GPS rumah berhasil diambil.",
                    )
                }
            } else {
                _uiState.update {
                    it.copy(
                        isLocatingHouse = false,
                        errorMessage = "Gagal mengambil koordinat GPS. Pastikan GPS & izin lokasi aktif.",
                    )
                }
            }
        }
    }

    fun updateRtName(v: String) = _uiState.update { it.copy(rtName = v, errorMessage = null) }
    fun updateRtAddress(v: String) = _uiState.update { it.copy(rtAddress = v, errorMessage = null) }
    fun updateRtDistrict(v: String) = _uiState.update { it.copy(rtDistrict = v, errorMessage = null) }
    fun updateRtCity(v: String) = _uiState.update { it.copy(rtCity = v, errorMessage = null) }
    fun updateCreatorPhone(v: String) = _uiState.update { it.copy(creatorPhone = v, errorMessage = null) }
    fun updateSetupDefaults(v: Boolean) = _uiState.update { it.copy(setupDefaults = v) }

    fun refreshPendingStatus() {
        if (_uiState.value.isLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null, infoMessage = null) }
            when (val res = restoreSessionUseCase()) {
                is AppResult.Success -> {
                    val session = res.data
                    if (session != null && session.activeMembership != null) {
                        _uiState.update { it.copy(isLoading = false) }
                        _effects.send(OnboardingUiEffect.SessionUpdated(session))
                    } else {
                        if (session != null) {
                            _effects.send(OnboardingUiEffect.SessionUpdated(session))
                        }
                        _uiState.update {
                            it.copy(
                                isLoading = false,
                                infoMessage = "Permintaan masih dalam peninjauan pengurus RT.",
                            )
                        }
                    }
                }
                is AppResult.Failure -> _uiState.update {
                    it.copy(isLoading = false, errorMessage = res.error.message)
                }
            }
        }
    }

    fun validateInvitation() {
        val current = _uiState.value
        if (current.isLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null, infoMessage = null) }
            when (val res = validateInvitationUseCase(current.inviteCode)) {
                is AppResult.Success -> _uiState.update {
                    it.copy(isLoading = false, validatedInvitation = res.data)
                }
                is AppResult.Failure -> _uiState.update {
                    it.copy(isLoading = false, errorMessage = res.error.message)
                }
            }
        }
    }

    fun submitJoinRequest() {
        val current = _uiState.value
        if (current.isLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null, infoMessage = null) }
            when (
                val res = submitJoinRequestUseCase(
                    code = current.inviteCode,
                    fullName = current.joinFullName,
                    phone = current.joinPhone,
                    houseCode = current.requestedHouseCode,
                    note = current.joinNote,
                    latitude = current.joinLatitude,
                    longitude = current.joinLongitude,
                )
            ) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            infoMessage = "Permintaan bergabung terkirim. Menunggu persetujuan pengurus RT.",
                        )
                    }
                    _effects.send(OnboardingUiEffect.SessionUpdated(res.data))
                }
                is AppResult.Failure -> _uiState.update {
                    it.copy(isLoading = false, errorMessage = res.error.message)
                }
            }
        }
    }

    fun createTenant() {
        val current = _uiState.value
        if (current.isLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (
                val res = createTenantUseCase(
                    name = current.rtName,
                    address = current.rtAddress,
                    district = current.rtDistrict,
                    city = current.rtCity,
                    creatorPhone = current.creatorPhone,
                    setupDefaults = current.setupDefaults,
                )
            ) {
                is AppResult.Success -> {
                    val session = res.data
                    if (session.activeMembership != null) {
                        _uiState.update { it.copy(isLoading = false) }
                        _effects.send(OnboardingUiEffect.SessionUpdated(session))
                    } else {
                        _uiState.update {
                            it.copy(
                                isLoading = false,
                                infoMessage = "Pengajuan RT berhasil dikirim! Menunggu persetujuan Super Admin melalui WhatsApp.",
                            )
                        }
                    }
                }
                is AppResult.Failure -> _uiState.update {
                    it.copy(isLoading = false, errorMessage = res.error.message)
                }
            }
        }
    }

    fun createDemoWorkspace() {
        if (_uiState.value.isLoading) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            when (val res = createDemoWorkspaceUseCase()) {
                is AppResult.Success -> {
                    val session = res.data
                    if (session.activeMembership != null) {
                        _uiState.update { it.copy(isLoading = false) }
                        _effects.send(OnboardingUiEffect.SessionUpdated(session))
                    } else {
                        _uiState.update {
                            it.copy(
                                isLoading = false,
                                infoMessage = "Pengajuan RT berhasil dikirim! Menunggu persetujuan Super Admin melalui WhatsApp.",
                            )
                        }
                    }
                }
                is AppResult.Failure -> _uiState.update {
                    it.copy(isLoading = false, errorMessage = res.error.message)
                }
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            logoutUseCase()
            _effects.send(OnboardingUiEffect.LoggedOut)
        }
    }
}
