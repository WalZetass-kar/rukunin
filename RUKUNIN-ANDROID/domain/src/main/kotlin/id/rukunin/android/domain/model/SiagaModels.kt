package id.rukunin.android.domain.model

enum class SafetyStatusType(val wire: String, val labelId: String) {
    SAFE("safe", "Aman"),
    NEED_HELP("need_help", "Butuh Bantuan"),
    INJURED("injured", "Terluka"),
    UNKNOWN("unknown", "Belum Lapor"),
    OFFLINE("offline", "Offline");

    companion object {
        fun fromWire(raw: String): SafetyStatusType =
            entries.firstOrNull { it.wire == raw.lowercase() } ?: UNKNOWN
    }
}

enum class EmergencyType(val wire: String, val labelId: String) {
    FIRE("fire", "Kebakaran"),
    CRIME_SECURITY("crime_security", "Keamanan"),
    MEDICAL("medical", "Medis"),
    ACCIDENT("accident", "Kecelakaan"),
    DISASTER("disaster", "Bencana"),
    OTHER("other", "Lainnya");

    companion object {
        fun fromWire(raw: String): EmergencyType =
            entries.firstOrNull { it.wire == raw.lowercase() } ?: OTHER
    }
}

data class SiagaChannel(
    val id: String,
    val groupId: String,
    val name: String,
    val channelCode: String,
    val channelType: String,
    val pttAdminOnly: Boolean = true,
)

data class SiagaGroup(
    val id: String,
    val name: String,
    val groupType: String,
    val pttMaxDurationSec: Int,
    val canPtt: Boolean,
    val canSendSos: Boolean,
    val canShareLocation: Boolean,
    val canOverridePtt: Boolean,
    val isMutedByAdmin: Boolean,
    val groupRole: String,
    val channels: List<SiagaChannel>,
)

data class SiagaGroupMember(
    val id: String,
    val userId: String,
    val fullName: String,
    val groupRole: String,
    val canPtt: Boolean,
    val isMutedByAdmin: Boolean,
)

data class SiagaChatMessage(
    val id: String,
    val clientMessageId: String,
    val groupId: String,
    val senderUserId: String,
    val senderName: String,
    val content: String,
    val messageType: String,
    val originMode: String,
    val deliveryStatus: String, // queued_local | synced_server | delivered | read
    val originCreatedAt: String,
)

data class SosResponseItem(
    val id: String,
    val responderUserId: String,
    val responderName: String,
    val responseType: String,
    val etaMinutes: Int?,
    val note: String?,
    val respondedAt: String,
)

data class SosAlert(
    val id: String,
    val groupId: String,
    val groupName: String?,
    val senderUserId: String,
    val senderName: String,
    val emergencyType: EmergencyType,
    val title: String,
    val description: String?,
    val latitude: Double?,
    val longitude: Double?,
    val accuracyMeters: Int?,
    val locationFreshness: String,
    val status: String,
    val escalationLevel: Int,
    val originMode: String,
    val triggeredAt: String,
    val responses: List<SosResponseItem>,
)

data class MemberLocation(
    val shareId: String,
    val userId: String,
    val fullName: String,
    val shareMode: String,
    val precisionLevel: String,
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Int?,
    val freshnessState: String,
    val recordedAt: String,
    val expiresAt: String,
)

data class MemberSafetyStatus(
    val userId: String,
    val fullName: String,
    val status: SafetyStatusType,
    val statusNote: String?,
    val clientUpdatedAt: String,
    val isStale: Boolean,
)

data class SiagaBootstrapData(
    val currentUserId: String,
    val myRole: String = "resident",
    val mySafetyStatus: MemberSafetyStatus?,
    val groups: List<SiagaGroup>,
    val activeSos: List<SosAlert>,
    val memberStatuses: List<MemberSafetyStatus>,
    val onlineUserCount: Int,
)

sealed interface PttFloorUiState {
    data object Idle : PttFloorUiState
    data object Requesting : PttFloorUiState
    data class Transmitting(val maxDurationSec: Int, val remainingSec: Int) : PttFloorUiState
    data class Receiving(val speakerName: String, val priority: String) : PttFloorUiState
    data class Denied(val message: String) : PttFloorUiState
}

data class RondaAssignment(
    val id: String,
    val residentId: String,
    val fullName: String,
    val houseCode: String,
    val isLeader: Boolean,
    val isMe: Boolean,
)

data class RondaDaySchedule(
    val id: String,
    val dayOfWeek: Int,
    val dayLabel: String,
    val shiftName: String,
    val startTime: String,
    val endTime: String,
    val postLocation: String,
    val notes: String?,
    val isActive: Boolean,
    val isToday: Boolean,
    val isMine: Boolean,
    val assignments: List<RondaAssignment>,
)

data class MyRondaSummary(
    val scheduleId: String,
    val dayOfWeek: Int,
    val dayLabel: String,
    val shiftName: String,
    val startTime: String,
    val endTime: String,
    val postLocation: String,
    val isToday: Boolean,
    val isLeader: Boolean,
    val teammatesCount: Int,
)

data class RondaResidentOption(
    val id: String,
    val fullName: String,
    val houseCode: String,
)

data class RondaScheduleData(
    val canManage: Boolean,
    val todayDayOfWeek: Int,
    val todayLabel: String,
    val mySchedules: List<MyRondaSummary>,
    val schedules: List<RondaDaySchedule>,
    val availableResidents: List<RondaResidentOption>,
)
