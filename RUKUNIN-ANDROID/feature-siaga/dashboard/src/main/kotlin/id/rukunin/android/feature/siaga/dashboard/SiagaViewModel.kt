package id.rukunin.android.feature.siaga.dashboard

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import id.rukunin.android.core.common.AppResult
import id.rukunin.android.core.location.LocationTracker
import id.rukunin.android.core.p2p.P2pPeerInfo
import id.rukunin.android.core.p2p.WifiDirectP2pManager
import id.rukunin.android.core.security.SessionVault
import id.rukunin.android.domain.model.ConnectivityMode
import id.rukunin.android.domain.model.ConnectivitySnapshot
import id.rukunin.android.domain.model.EmergencyType
import id.rukunin.android.domain.model.MemberLocation
import id.rukunin.android.domain.model.MemberSafetyStatus
import id.rukunin.android.domain.model.PttFloorUiState
import id.rukunin.android.domain.model.RondaScheduleData
import id.rukunin.android.domain.model.SafetyStatusType
import id.rukunin.android.domain.model.SiagaChannel
import id.rukunin.android.domain.model.SiagaChatMessage
import id.rukunin.android.domain.model.SiagaGroup
import id.rukunin.android.domain.model.SiagaGroupMember
import id.rukunin.android.domain.model.SosAlert
import id.rukunin.android.domain.repository.ConnectionArbiter
import id.rukunin.android.domain.repository.OutboxSyncManager
import id.rukunin.android.domain.repository.SiagaLiveUpdate
import id.rukunin.android.domain.repository.SiagaPttController
import id.rukunin.android.domain.repository.SiagaRepository
import id.rukunin.android.domain.usecase.SendGroupMessageUseCase
import id.rukunin.android.domain.usecase.TriggerSosUseCase
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.time.ZoneId
import java.time.ZonedDateTime
import javax.inject.Inject

enum class SiagaSubRoute {
    MAIN,
    CHAT,
    SOS,
    LOCATION,
    STATUS,
    MEMBERS,
    RONDA,
}

data class SiagaUiState(
    val isLoading: Boolean = true,
    val isSubmitting: Boolean = false,
    val error: String? = null,
    val feedbackMessage: String? = null,
    val subRoute: SiagaSubRoute = SiagaSubRoute.MAIN,
    val currentUserId: String = "",
    val myRole: String = "resident",
    val groups: List<SiagaGroup> = emptyList(),
    val selectedGroupId: String? = null,
    val selectedChannelId: String? = null,
    val members: List<SiagaGroupMember> = emptyList(),
    val messages: List<SiagaChatMessage> = emptyList(),
    val sosAlerts: List<SosAlert> = emptyList(),
    val locations: List<MemberLocation> = emptyList(),
    val activeLocationShareId: String? = null,
    val memberStatuses: List<MemberSafetyStatus> = emptyList(),
    val myStatus: SafetyStatusType = SafetyStatusType.UNKNOWN,
    val onlineUserCount: Int = 0,
    val connectivity: ConnectivitySnapshot = ConnectivitySnapshot(ConnectivityMode.ONLINE_DEGRADED, true),
    val pendingOutboxCount: Int = 0,
    val wsConnected: Boolean = false,
    val floorState: PttFloorUiState = PttFloorUiState.Idle,
    val speakerMuted: Boolean = false,
    val hasMicPermission: Boolean = false,
    val hasLocationPermission: Boolean = false,
    val hasNearbyPermission: Boolean = false,
    val p2pPeers: List<P2pPeerInfo> = emptyList(),
    val p2pConnectedCount: Int = 0,
    val p2pStatusMessage: String? = null,
    val rondaSchedule: RondaScheduleData? = null,
    val isRondaMutating: Boolean = false,
) {
    val selectedGroup: SiagaGroup?
        get() = groups.firstOrNull { it.id == selectedGroupId } ?: groups.firstOrNull()

    val selectedChannel: SiagaChannel?
        get() {
            val chs = selectedGroup?.channels.orEmpty()
            return chs.firstOrNull { it.id == selectedChannelId } ?: chs.firstOrNull()
        }

    val isBroadcastSpeaker: Boolean
        get() = myRole in setOf("rt_chair", "staff", "treasurer") ||
            selectedGroup?.groupRole in setOf("group_admin", "coordinator")

    val canTransmitPtt: Boolean
        get() {
            val grp = selectedGroup
            val channelAdminOnly = selectedChannel?.pttAdminOnly ?: true
            if (channelAdminOnly && !isBroadcastSpeaker) return false
            return isBroadcastSpeaker ||
                (grp?.canPtt != false && grp?.isMutedByAdmin != true && grp?.groupRole != "listener_only")
        }

    val activeSosCount: Int
        get() = sosAlerts.count { it.status == "triggered" || it.status == "acknowledged" }
}

@HiltViewModel
class SiagaViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val siagaRepository: SiagaRepository,
    private val pttController: SiagaPttController,
    private val sendGroupMessageUseCase: SendGroupMessageUseCase,
    private val triggerSosUseCase: TriggerSosUseCase,
    private val connectionArbiter: ConnectionArbiter,
    private val outboxSyncManager: OutboxSyncManager,
    private val locationTracker: LocationTracker,
    private val wifiDirectP2pManager: WifiDirectP2pManager,
    private val sessionVault: SessionVault,
) : ViewModel() {

    private val _uiState = MutableStateFlow(
        SiagaUiState(
            hasMicPermission = checkMicPermission(),
            hasLocationPermission = locationTracker.hasLocationPermission(),
            hasNearbyPermission = wifiDirectP2pManager.hasNearbyPermission(),
        ),
    )
    val uiState: StateFlow<SiagaUiState> = _uiState.asStateFlow()

    private var locationLoopJob: Job? = null

    init {
        viewModelScope.launch {
            loadBootstrap()
            pttController.connectRealtime()
        }
        viewModelScope.launch {
            pttController.wsConnected.collect { connected ->
                _uiState.update { it.copy(wsConnected = connected) }
            }
        }
        viewModelScope.launch {
            pttController.floorState.collect { floor ->
                _uiState.update { it.copy(floorState = floor) }
            }
        }
        viewModelScope.launch {
            pttController.speakerMuted.collect { muted ->
                _uiState.update { it.copy(speakerMuted = muted) }
            }
        }
        viewModelScope.launch {
            connectionArbiter.connectivityFlow.collect { snap ->
                _uiState.update { it.copy(connectivity = snap) }
            }
        }
        viewModelScope.launch {
            wifiDirectP2pManager.peers.collect { peers ->
                _uiState.update { it.copy(p2pPeers = peers) }
            }
        }
        viewModelScope.launch {
            wifiDirectP2pManager.connectedPeerCount.collect { count ->
                _uiState.update { it.copy(p2pConnectedCount = count) }
            }
        }
        viewModelScope.launch {
            wifiDirectP2pManager.statusMessage.collect { msg ->
                _uiState.update { it.copy(p2pStatusMessage = msg) }
            }
        }
        viewModelScope.launch {
            val tenantId = sessionVault.readActiveTenantIdBlocking().orEmpty()
            if (tenantId.isNotBlank()) {
                outboxSyncManager.observePendingCount(tenantId).collect { count ->
                    _uiState.update { it.copy(pendingOutboxCount = count) }
                }
            }
        }
        viewModelScope.launch {
            pttController.incomingUpdates.collect { update ->
                when (update) {
                    is SiagaLiveUpdate.Chat -> {
                        if (update.groupId == _uiState.value.selectedGroup?.id) {
                            refreshMessages(update.groupId)
                        }
                    }
                    is SiagaLiveUpdate.Sos -> refreshSosAlerts()
                    is SiagaLiveUpdate.Location -> {
                        if (update.groupId == _uiState.value.selectedGroup?.id) {
                            refreshLocations(update.groupId)
                        }
                    }
                    SiagaLiveUpdate.StatusChanged, SiagaLiveUpdate.PresenceChanged -> loadBootstrap(showSpinner = false)
                    is SiagaLiveUpdate.Announcement -> Unit
                }
            }
        }
    }

    fun refreshPermissions() {
        _uiState.update {
            it.copy(
                hasMicPermission = checkMicPermission(),
                hasLocationPermission = locationTracker.hasLocationPermission(),
                hasNearbyPermission = wifiDirectP2pManager.hasNearbyPermission(),
            )
        }
    }

    fun startP2pDiscovery() {
        wifiDirectP2pManager.startDiscovery()
    }

    fun connectP2pPeer(deviceAddress: String) {
        wifiDirectP2pManager.connectToPeer(deviceAddress)
    }

    fun loadBootstrap(showSpinner: Boolean = true) {
        viewModelScope.launch {
            if (showSpinner) {
                _uiState.update { it.copy(isLoading = true, error = null) }
            }
            when (val res = siagaRepository.getBootstrap()) {
                is AppResult.Success -> {
                    val data = res.data
                    val targetGroupId = _uiState.value.selectedGroupId
                        ?.takeIf { id -> data.groups.any { it.id == id } }
                        ?: data.groups.firstOrNull()?.id

                    val targetGroup = data.groups.firstOrNull { it.id == targetGroupId }
                    val targetChannelId = _uiState.value.selectedChannelId
                        ?.takeIf { chId -> targetGroup?.channels?.any { it.id == chId } == true }
                        ?: targetGroup?.channels?.firstOrNull()?.id

                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            error = null,
                            currentUserId = data.currentUserId,
                            myRole = data.myRole,
                            groups = data.groups,
                            selectedGroupId = targetGroupId,
                            selectedChannelId = targetChannelId,
                            sosAlerts = data.activeSos,
                            memberStatuses = data.memberStatuses,
                            myStatus = data.mySafetyStatus?.status ?: it.myStatus,
                            onlineUserCount = data.onlineUserCount,
                        )
                    }
                    if (!targetGroupId.isNullOrBlank()) {
                        refreshGroupDetails(targetGroupId)
                    }
                    refreshRonda()
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isLoading = false, error = res.error.message) }
                    refreshRonda()
                }
            }
        }
    }

    fun selectGroup(groupId: String) {
        val nextChannelId = _uiState.value.groups.firstOrNull { it.id == groupId }?.channels?.firstOrNull()?.id
        _uiState.update { it.copy(selectedGroupId = groupId, selectedChannelId = nextChannelId) }
        viewModelScope.launch {
            refreshGroupDetails(groupId)
        }
    }

    fun selectChannel(channelId: String) {
        _uiState.update { it.copy(selectedChannelId = channelId) }
    }

    fun toggleChannelAdminOnly(channel: SiagaChannel) {
        if (!_uiState.value.isBroadcastSpeaker) return
        val nextAdminOnly = !channel.pttAdminOnly
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            when (val res = siagaRepository.updateChannelAdminOnly(channel.id, nextAdminOnly)) {
                is AppResult.Success -> {
                    _uiState.update { cur ->
                        cur.copy(
                            isSubmitting = false,
                            groups = cur.groups.map { grp ->
                                grp.copy(
                                    channels = grp.channels.map { ch ->
                                        if (ch.id == channel.id) res.data else ch
                                    },
                                )
                            },
                            feedbackMessage = if (nextAdminOnly) {
                                "Kanal ${channel.channelCode} dikunci khusus Pengurus RT."
                            } else {
                                "Kanal ${channel.channelCode} dibuka untuk semua anggota."
                            },
                        )
                    }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false, error = res.error.message) }
                }
            }
        }
    }

    fun navigateTo(route: SiagaSubRoute) {
        _uiState.update { it.copy(subRoute = route, error = null) }
        if (route == SiagaSubRoute.RONDA) {
            viewModelScope.launch { refreshRonda() }
            return
        }
        val gid = _uiState.value.selectedGroup?.id ?: return
        viewModelScope.launch {
            when (route) {
                SiagaSubRoute.CHAT -> refreshMessages(gid)
                SiagaSubRoute.SOS -> refreshSosAlerts()
                SiagaSubRoute.LOCATION -> refreshLocations(gid)
                SiagaSubRoute.MEMBERS -> refreshMembers(gid)
                SiagaSubRoute.MAIN, SiagaSubRoute.STATUS, SiagaSubRoute.RONDA -> Unit
            }
        }
    }

    fun startPtt() {
        val cur = _uiState.value
        val group = cur.selectedGroup ?: return
        val channel = cur.selectedChannel ?: return
        if (!cur.canTransmitPtt) {
            _uiState.update {
                it.copy(
                    error = "Mode Channel aktif: hanya Pengurus RT yang dapat berbicara di Walkie-Talkie.",
                )
            }
            return
        }
        pttController.requestAndTransmit(
            groupId = group.id,
            channelId = channel.id,
            allowTransmit = cur.canTransmitPtt,
        )
    }

    fun stopPtt() {
        val channelId = _uiState.value.selectedChannel?.id.orEmpty()
        pttController.stopTransmitting(channelId)
    }

    fun toggleSpeakerMute() {
        pttController.setSpeakerMuted(!_uiState.value.speakerMuted)
    }

    fun refreshCurrentGroupChat() {
        val gid = _uiState.value.selectedGroup?.id ?: return
        viewModelScope.launch {
            refreshMessages(gid)
        }
    }

    fun sendQuickLocationInChat() {
        val gid = _uiState.value.selectedGroup?.id ?: return
        viewModelScope.launch {
            if (!locationTracker.hasLocationPermission()) {
                _uiState.update { it.copy(error = "Izin lokasi diperlukan untuk mengirim titik koordinat.") }
                return@launch
            }
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            val snap = locationTracker.captureOneShot(3_000L)
            if (snap.latitude == null || snap.longitude == null) {
                _uiState.update { it.copy(isSubmitting = false, error = "Lokasi belum terbaca. Pastikan GPS aktif.") }
                return@launch
            }
            val latStr = String.format(java.util.Locale.US, "%.5f", snap.latitude)
            val lngStr = String.format(java.util.Locale.US, "%.5f", snap.longitude)
            _uiState.update { it.copy(isSubmitting = false) }
            sendChatMessage("Lokasi saya: https://maps.google.com/?q=$latStr,$lngStr")
        }
    }

    fun sendChatMessage(content: String) {
        val gid = _uiState.value.selectedGroup?.id ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            when (val res = sendGroupMessageUseCase(gid, content)) {
                is AppResult.Success -> {
                    val queuedMsg = if (res.data.deliveryStatus == "queued_local") {
                        "Pesan disimpan di antrean lokal — akan dikirim otomatis saat online."
                    } else null
                    _uiState.update { cur ->
                        cur.copy(
                            isSubmitting = false,
                            messages = (cur.messages + res.data).distinctBy { it.clientMessageId },
                            feedbackMessage = queuedMsg,
                        )
                    }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false, error = res.error.message) }
                }
            }
        }
    }

    fun triggerSos(type: EmergencyType, title: String, description: String?) {
        val nowWib = ZonedDateTime.now(ZoneId.of("Asia/Jakarta"))
        val totalMin = nowWib.hour * 60 + nowWib.minute
        if (totalMin < 8 * 60 || totalMin >= 17 * 60) {
            val hhmm = String.format(java.util.Locale.US, "%02d:%02d", nowWib.hour, nowWib.minute)
            _uiState.update {
                it.copy(
                    error = "Pengiriman SOS hanya aktif pukul 08:00 – 17:00 WIB (saat ini $hhmm WIB). Gunakan fitur Chat atau Status Keselamatan di luar jam tersebut.",
                )
            }
            return
        }
        val gid = _uiState.value.selectedGroup?.id ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            when (val res = triggerSosUseCase(gid, type, title, description)) {
                is AppResult.Success -> {
                    val feedback = if (res.data.originMode == "queued_local") {
                        "Tidak ada koneksi internet. SOS disimpan di antrean lokal dan akan dikirim saat tersambung."
                    } else {
                        "Peringatan SOS darurat berhasil disiarkan ke grup."
                    }
                    _uiState.update {
                        it.copy(
                            isSubmitting = false,
                            sosAlerts = listOf(res.data) + it.sosAlerts,
                            feedbackMessage = feedback,
                        )
                    }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false, error = res.error.message) }
                }
            }
        }
    }

    fun respondToSos(sosId: String, responseType: String, etaMinutes: Int? = 5) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            when (val res = siagaRepository.ackSos(sosId, responseType, etaMinutes, null)) {
                is AppResult.Success -> {
                    refreshSosAlerts()
                    _uiState.update {
                        it.copy(isSubmitting = false, feedbackMessage = "Respon SOS tercatat.")
                    }
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, error = res.error.message) }
            }
        }
    }

    fun resolveSos(sosId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            when (val res = siagaRepository.resolveSos(sosId, "resolved", "Ditangani di lapangan")) {
                is AppResult.Success -> {
                    refreshSosAlerts()
                    _uiState.update {
                        it.copy(isSubmitting = false, feedbackMessage = "Kejadian SOS ditandai selesai.")
                    }
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, error = res.error.message) }
            }
        }
    }

    fun startLocationSharing(durationMinutes: Int = 60, precisionLevel: String = "exact") {
        val gid = _uiState.value.selectedGroup?.id ?: return
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            when (val res = siagaRepository.startLocationShare(gid, durationMinutes, precisionLevel)) {
                is AppResult.Success -> {
                    val shareId = res.data
                    _uiState.update {
                        it.copy(
                            isSubmitting = false,
                            activeLocationShareId = shareId,
                            feedbackMessage = "Berbagi lokasi aktif ($durationMinutes menit).",
                        )
                    }
                    startLocationPushLoop(shareId, gid)
                    refreshLocations(gid)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, error = res.error.message) }
            }
        }
    }

    fun stopLocationSharing() {
        val shareId = _uiState.value.activeLocationShareId ?: return
        val gid = _uiState.value.selectedGroup?.id
        locationLoopJob?.cancel()
        locationLoopJob = null
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            when (val res = siagaRepository.stopLocationShare(shareId)) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isSubmitting = false,
                            activeLocationShareId = null,
                            feedbackMessage = "Berbagi lokasi dihentikan.",
                        )
                    }
                    if (!gid.isNullOrBlank()) refreshLocations(gid)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, error = res.error.message) }
            }
        }
    }

    fun updateMyStatus(status: SafetyStatusType, note: String?) {
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true, error = null) }
            when (val res = siagaRepository.updateMyStatus(status, note?.trim()?.takeIf { it.isNotEmpty() })) {
                is AppResult.Success -> {
                    _uiState.update {
                        it.copy(
                            isSubmitting = false,
                            myStatus = status,
                            feedbackMessage = "Status keselamatan diperbarui: ${status.labelId}",
                        )
                    }
                    loadBootstrap(showSpinner = false)
                }
                is AppResult.Failure -> _uiState.update { it.copy(isSubmitting = false, error = res.error.message) }
            }
        }
    }

    fun clearFeedback() {
        _uiState.update { it.copy(feedbackMessage = null) }
    }

    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }

    fun reloadRonda() {
        viewModelScope.launch { refreshRonda() }
    }

    fun assignRonda(dayOfWeek: Int, residentId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isRondaMutating = true, error = null) }
            when (val res = siagaRepository.assignRonda(dayOfWeek, residentId)) {
                is AppResult.Success -> {
                    refreshRonda()
                    _uiState.update { it.copy(isRondaMutating = false, feedbackMessage = "Petugas ronda ditambahkan") }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isRondaMutating = false, error = res.error.message) }
                }
            }
        }
    }

    fun removeRondaAssignment(assignmentId: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isRondaMutating = true, error = null) }
            when (val res = siagaRepository.removeRondaAssignment(assignmentId)) {
                is AppResult.Success -> {
                    refreshRonda()
                    _uiState.update { it.copy(isRondaMutating = false, feedbackMessage = "Petugas dihapus dari jadwal") }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isRondaMutating = false, error = res.error.message) }
                }
            }
        }
    }

    fun autoGenerateRonda() {
        viewModelScope.launch {
            _uiState.update { it.copy(isRondaMutating = true, error = null) }
            when (val res = siagaRepository.autoGenerateRonda()) {
                is AppResult.Success -> {
                    refreshRonda()
                    _uiState.update { it.copy(isRondaMutating = false, feedbackMessage = "Jadwal 7 hari otomatis dibagi rata") }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isRondaMutating = false, error = res.error.message) }
                }
            }
        }
    }

    fun remindRonda() {
        viewModelScope.launch {
            _uiState.update { it.copy(isRondaMutating = true, error = null) }
            when (val res = siagaRepository.remindRonda()) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isRondaMutating = false, feedbackMessage = res.data) }
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isRondaMutating = false, error = res.error.message) }
                }
            }
        }
    }

    private suspend fun refreshRonda() {
        val res = siagaRepository.getRondaSchedule()
        if (res is AppResult.Success) {
            _uiState.update { it.copy(rondaSchedule = res.data) }
        }
    }

    private fun startLocationPushLoop(shareId: String, groupId: String) {
        locationLoopJob?.cancel()
        locationLoopJob = viewModelScope.launch {
            while (isActive && _uiState.value.activeLocationShareId == shareId) {
                delay(15_000L)
                if (_uiState.value.activeLocationShareId == shareId) {
                    siagaRepository.pushLocationUpdate(shareId)
                    refreshLocations(groupId)
                }
            }
        }
    }

    private suspend fun refreshGroupDetails(groupId: String) {
        refreshMembers(groupId)
        refreshMessages(groupId)
        refreshLocations(groupId)
    }

    private suspend fun refreshMembers(groupId: String) {
        val res = siagaRepository.getGroupMembers(groupId)
        if (res is AppResult.Success) {
            _uiState.update { it.copy(members = res.data) }
        }
    }

    private suspend fun refreshMessages(groupId: String) {
        val res = siagaRepository.getGroupMessages(groupId)
        if (res is AppResult.Success) {
            _uiState.update { it.copy(messages = res.data) }
        }
    }

    private suspend fun refreshSosAlerts() {
        val res = siagaRepository.getSosAlerts()
        if (res is AppResult.Success) {
            _uiState.update { it.copy(sosAlerts = res.data) }
        }
    }

    private suspend fun refreshLocations(groupId: String) {
        val res = siagaRepository.getGroupLocations(groupId)
        if (res is AppResult.Success) {
            val (locs, activeId) = res.data
            _uiState.update { it.copy(locations = locs, activeLocationShareId = activeId ?: it.activeLocationShareId) }
        }
    }

    private fun checkMicPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    override fun onCleared() {
        stopPtt()
        locationLoopJob?.cancel()
        super.onCleared()
    }
}
