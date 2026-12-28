package id.rukunin.android.domain.repository

import id.rukunin.android.core.common.AppResult
import id.rukunin.android.domain.model.EmergencyType
import id.rukunin.android.domain.model.MemberLocation
import id.rukunin.android.domain.model.PttFloorUiState
import id.rukunin.android.domain.model.RondaScheduleData
import id.rukunin.android.domain.model.SafetyStatusType
import id.rukunin.android.domain.model.SiagaBootstrapData
import id.rukunin.android.domain.model.SiagaChannel
import id.rukunin.android.domain.model.SiagaChatMessage
import id.rukunin.android.domain.model.SiagaGroupMember
import id.rukunin.android.domain.model.SosAlert
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

sealed interface SiagaLiveUpdate {
    data class Chat(val groupId: String) : SiagaLiveUpdate
    data class Sos(val sosId: String, val title: String, val senderName: String, val isNew: Boolean) : SiagaLiveUpdate
    data class Location(val groupId: String) : SiagaLiveUpdate
    data object StatusChanged : SiagaLiveUpdate
    data object PresenceChanged : SiagaLiveUpdate
    data class Announcement(val announcementId: String, val title: String) : SiagaLiveUpdate
}

interface SiagaRepository {
    suspend fun getBootstrap(): AppResult<SiagaBootstrapData>
    suspend fun updateChannelAdminOnly(channelId: String, pttAdminOnly: Boolean): AppResult<SiagaChannel>
    suspend fun registerCurrentDevice(): AppResult<String>
    suspend fun getGroupMembers(groupId: String): AppResult<List<SiagaGroupMember>>
    suspend fun getGroupMessages(groupId: String): AppResult<List<SiagaChatMessage>>
    suspend fun sendGroupMessage(groupId: String, content: String, messageType: String = "text"): AppResult<SiagaChatMessage>
    suspend fun getSosAlerts(): AppResult<List<SosAlert>>
    suspend fun triggerSos(
        groupId: String,
        emergencyType: EmergencyType,
        title: String,
        description: String?,
    ): AppResult<SosAlert>

    suspend fun ackSos(sosId: String, responseType: String, etaMinutes: Int?, note: String?): AppResult<Unit>
    suspend fun resolveSos(sosId: String, resolutionStatus: String, note: String?): AppResult<Unit>
    suspend fun startLocationShare(groupId: String, durationMinutes: Int, precisionLevel: String): AppResult<String>
    suspend fun stopLocationShare(shareId: String): AppResult<Unit>
    suspend fun pushLocationUpdate(shareId: String): AppResult<Unit>
    suspend fun getGroupLocations(groupId: String): AppResult<Pair<List<MemberLocation>, String?>>
    suspend fun updateMyStatus(status: SafetyStatusType, note: String?): AppResult<Unit>
    suspend fun getRondaSchedule(): AppResult<RondaScheduleData>
    suspend fun assignRonda(dayOfWeek: Int, residentId: String): AppResult<Unit>
    suspend fun removeRondaAssignment(assignmentId: String): AppResult<Unit>
    suspend fun autoGenerateRonda(): AppResult<Unit>
    suspend fun remindRonda(): AppResult<String>
}

interface SiagaPttController {
    val wsConnected: StateFlow<Boolean>
    val floorState: StateFlow<PttFloorUiState>
    val speakerMuted: StateFlow<Boolean>
    val incomingUpdates: Flow<SiagaLiveUpdate>

    suspend fun connectRealtime()
    fun disconnectRealtime()
    fun requestAndTransmit(
        groupId: String,
        channelId: String,
        priority: String = "normal",
        allowTransmit: Boolean = true,
    )
    fun stopTransmitting(channelId: String)
    fun setSpeakerMuted(muted: Boolean)
}
