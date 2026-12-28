package id.rukunin.android.core.network.dto

import kotlinx.serialization.Serializable

@Serializable
data class SiagaSafetyStatusDto(
    val userId: String = "",
    val fullName: String = "",
    val safetyStatus: String = "unknown",
    val statusNote: String? = null,
    val clientUpdatedAt: String = "",
    val expiresAt: String = "",
    val isStale: Boolean = false,
)

@Serializable
data class SiagaBootstrapMeDto(
    val userId: String,
    val fullName: String,
    val role: String,
    val tenantId: String,
    val tenantName: String,
    val safetyStatus: SiagaSafetyStatusDto? = null,
)

@Serializable
data class SiagaGroupMembershipDto(
    val id: String = "",
    val groupRole: String = "member",
    val canPtt: Boolean = true,
    val canSendSos: Boolean = true,
    val canShareLocation: Boolean = true,
    val canActAsBridge: Boolean = false,
    val canOverridePtt: Boolean = false,
    val isMutedByAdmin: Boolean = false,
)

@Serializable
data class SiagaChannelDto(
    val id: String,
    val groupId: String,
    val name: String,
    val channelCode: String,
    val channelType: String = "ptt_voice",
    val pttAdminOnly: Boolean = true,
    val priorityLevel: Int = 1,
)

@Serializable
data class UpdateChannelModeRequestDto(
    val pttAdminOnly: Boolean,
)

@Serializable
data class SingleChannelResponseDto(
    val channel: SiagaChannelDto,
)

@Serializable
data class SiagaGroupDto(
    val id: String,
    val name: String,
    val slug: String = "",
    val groupType: String = "neighborhood_rt",
    val description: String? = null,
    val isDefault: Boolean = false,
    val isActive: Boolean = true,
    val pttMaxDurationSec: Int = 30,
    val myMembership: SiagaGroupMembershipDto? = null,
    val channels: List<SiagaChannelDto> = emptyList(),
)

@Serializable
data class SiagaDeviceDto(
    val id: String,
    val userId: String,
    val ownerName: String? = null,
    val deviceUuid: String,
    val deviceName: String,
    val platform: String = "android",
    val trustStatus: String = "trusted",
    val supportsWifiDirect: Boolean = true,
    val supportsBle: Boolean = true,
    val lastSeenAt: String? = null,
)

@Serializable
data class SiagaOnlineUserDto(
    val user_id: String = "",
    val full_name: String = "",
    val connection_mode: String = "online_ws",
)

@Serializable
data class SiagaSosResponseItemDto(
    val id: String = "",
    val responderUserId: String = "",
    val responderName: String = "",
    val responseType: String = "ack",
    val etaMinutes: Int? = null,
    val note: String? = null,
    val respondedAt: String = "",
)

@Serializable
data class SiagaSosAlertDto(
    val id: String,
    val groupId: String,
    val groupName: String? = null,
    val senderUserId: String,
    val senderName: String = "",
    val emergencyType: String,
    val severity: String = "critical",
    val title: String,
    val description: String? = null,
    val latitude: String? = null,
    val longitude: String? = null,
    val accuracyMeters: Int? = null,
    val locationFreshness: String = "unavailable",
    val status: String = "triggered",
    val escalationLevel: Int = 0,
    val originMode: String = "online",
    val triggeredAt: String = "",
    val acknowledgedAt: String? = null,
    val resolvedAt: String? = null,
    val resolutionNote: String? = null,
    val responses: List<SiagaSosResponseItemDto> = emptyList(),
)

@Serializable
data class SiagaBootstrapResponseDto(
    val me: SiagaBootstrapMeDto,
    val groups: List<SiagaGroupDto> = emptyList(),
    val activeSos: List<SiagaSosAlertDto> = emptyList(),
    val memberStatuses: List<SiagaSafetyStatusDto> = emptyList(),
    val myDevices: List<SiagaDeviceDto> = emptyList(),
    val activeBridgeCount: Int = 0,
    val onlineUsers: List<SiagaOnlineUserDto> = emptyList(),
)

@Serializable
data class RegisterDeviceRequestDto(
    val deviceUuid: String,
    val deviceName: String,
    val platform: String = "android",
    val osVersion: String,
    val appVersion: String,
    val publicIdentityKey: String,
    val publicSigningKey: String,
    val supportsWifiDirect: Boolean = true,
    val supportsBle: Boolean = true,
    val supportsWifiAware: Boolean = false,
    val batteryOptimizationExempt: Boolean = false,
)

@Serializable
data class RegisterDeviceResponseDto(
    val device: SiagaDeviceDto,
)

@Serializable
data class GroupMemberItemDto(
    val id: String,
    val userId: String,
    val fullName: String,
    val groupRole: String,
    val canPtt: Boolean = true,
    val canSendSos: Boolean = true,
    val canShareLocation: Boolean = true,
    val isMutedByAdmin: Boolean = false,
)

@Serializable
data class GroupMembersResponseDto(
    val members: List<GroupMemberItemDto> = emptyList(),
)

@Serializable
data class ReceiptSummaryDto(
    val delivered: Int = 0,
    val read: Int = 0,
)

@Serializable
data class SiagaMessageDto(
    val id: String,
    val groupId: String,
    val senderUserId: String,
    val senderName: String = "",
    val clientMessageId: String,
    val messageType: String = "text",
    val ciphertextPayload: String = "",
    val originMode: String = "online",
    val hopCount: Int = 0,
    val originCreatedAt: String = "",
    val serverReceivedAt: String = "",
    val receiptSummary: ReceiptSummaryDto = ReceiptSummaryDto(),
)

@Serializable
data class GroupMessagesResponseDto(
    val messages: List<SiagaMessageDto> = emptyList(),
)

@Serializable
data class SendMessageRequestDto(
    val clientMessageId: String,
    val messageType: String = "text",
    val content: String,
    val originMode: String = "online",
    val originCreatedAt: String,
)

@Serializable
data class SendMessageResponseDto(
    val message: SiagaMessageDto,
)

@Serializable
data class TriggerSosRequestDto(
    val groupId: String,
    val clientSosId: String,
    val emergencyType: String,
    val title: String,
    val description: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val accuracyMeters: Int? = null,
    val locationFreshness: String = "unavailable",
    val originMode: String = "online",
    val triggeredAt: String,
)

@Serializable
data class SosAlertsListResponseDto(
    val alerts: List<SiagaSosAlertDto> = emptyList(),
)

@Serializable
data class SingleSosResponseDto(
    val alert: SiagaSosAlertDto,
    val deduplicated: Boolean = false,
)

@Serializable
data class AckSosRequestDto(
    val responseType: String = "ack",
    val etaMinutes: Int? = null,
    val note: String? = null,
)

@Serializable
data class ResolveSosRequestDto(
    val resolutionStatus: String = "resolved",
    val resolutionNote: String? = null,
)

@Serializable
data class StartLocationShareRequestDto(
    val groupId: String,
    val shareMode: String = "timed_live",
    val precisionLevel: String = "exact",
    val durationMinutes: Int = 60,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val accuracyMeters: Int? = null,
)

@Serializable
data class ActiveLocationShareDto(
    val id: String = "",
    val shareId: String = "",
    val groupId: String = "",
    val userId: String = "",
    val shareMode: String = "timed_live",
    val precisionLevel: String = "exact",
    val expiresAt: String = "",
)

@Serializable
data class StartLocationShareResponseDto(
    val share: ActiveLocationShareDto,
)

@Serializable
data class LocationUpdateRequestDto(
    val locationShareId: String,
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Int? = null,
)

@Serializable
data class MemberLocationDto(
    val shareId: String,
    val userId: String,
    val fullName: String,
    val shareMode: String = "timed_live",
    val precisionLevel: String = "exact",
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Int? = null,
    val freshnessState: String = "realtime",
    val recordedAt: String = "",
    val expiresAt: String = "",
)

@Serializable
data class GroupLocationsResponseDto(
    val locations: List<MemberLocationDto> = emptyList(),
    val myActiveShare: ActiveLocationShareDto? = null,
)

@Serializable
data class UpdateSafetyStatusRequestDto(
    val safetyStatus: String,
    val statusNote: String? = null,
    val ttlHours: Int = 12,
)

@Serializable
data class RondaAssignmentDto(
    val id: String,
    val residentId: String,
    val userId: String? = null,
    val fullName: String,
    val houseCode: String,
    val phone: String? = null,
    val isLeader: Boolean = false,
    val note: String? = null,
    val isMe: Boolean = false,
)

@Serializable
data class RondaDayScheduleDto(
    val id: String,
    val dayOfWeek: Int,
    val dayLabel: String,
    val shiftName: String = "Ronda Malam",
    val startTime: String = "22:00",
    val endTime: String = "04:00",
    val postLocation: String = "Pos Kamling Utama",
    val notes: String? = null,
    val isActive: Boolean = true,
    val isToday: Boolean = false,
    val isMine: Boolean = false,
    val assignments: List<RondaAssignmentDto> = emptyList(),
)

@Serializable
data class MyRondaSummaryDto(
    val scheduleId: String,
    val dayOfWeek: Int,
    val dayLabel: String,
    val shiftName: String,
    val startTime: String,
    val endTime: String,
    val postLocation: String,
    val isToday: Boolean = false,
    val isLeader: Boolean = false,
    val teammatesCount: Int = 0,
)

@Serializable
data class RondaResidentOptionDto(
    val id: String,
    val fullName: String,
    val phone: String? = null,
    val isPrimaryPayer: Boolean = false,
    val houseCode: String,
)

@Serializable
data class RondaScheduleResponseDto(
    val canManage: Boolean = false,
    val todayDayOfWeek: Int = 1,
    val todayLabel: String = "",
    val myResidentId: String? = null,
    val mySchedules: List<MyRondaSummaryDto> = emptyList(),
    val schedules: List<RondaDayScheduleDto> = emptyList(),
    val availableResidents: List<RondaResidentOptionDto> = emptyList(),
)

@Serializable
data class RondaAssignRequestDto(
    val dayOfWeek: Int,
    val residentId: String,
    val isLeader: Boolean = false,
)

@Serializable
data class RondaRemindResponseDto(
    val dayLabel: String = "",
    val assignedCount: Int = 0,
    val siagaNotified: Boolean = false,
    val waConnected: Boolean = false,
    val waSentCount: Int = 0,
)
