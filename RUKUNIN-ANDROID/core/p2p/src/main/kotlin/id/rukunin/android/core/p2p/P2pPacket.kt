package id.rukunin.android.core.p2p

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

data class P2pPeerInfo(
    val deviceAddress: String,
    val deviceName: String,
    val isConnected: Boolean = false,
)

@Serializable
sealed interface P2pPacket {
    @Serializable
    @SerialName("chat")
    data class ChatPacket(
        val clientMessageId: String,
        val groupId: String,
        val senderUserId: String,
        val senderName: String,
        val content: String,
        val originCreatedAt: String,
    ) : P2pPacket

    @Serializable
    @SerialName("sos")
    data class SosPacket(
        val clientSosId: String,
        val groupId: String,
        val senderUserId: String,
        val senderName: String,
        val emergencyType: String,
        val title: String,
        val description: String? = null,
        val latitude: Double? = null,
        val longitude: Double? = null,
        val accuracyMeters: Int? = null,
        val locationFreshness: String = "unavailable",
        val triggeredAt: String,
    ) : P2pPacket

    @Serializable
    @SerialName("ptt_start")
    data class PttStartPacket(
        val channelId: String,
        val speakerUserId: String,
        val speakerName: String,
    ) : P2pPacket

    @Serializable
    @SerialName("ptt_audio")
    data class PttAudioPacket(
        val channelId: String,
        val speakerUserId: String,
        val speakerName: String,
        val base64Pcm: String,
        val seq: Int,
    ) : P2pPacket

    @Serializable
    @SerialName("ptt_stop")
    data class PttStopPacket(
        val channelId: String,
        val speakerUserId: String,
    ) : P2pPacket

    @Serializable
    @SerialName("relay_envelope")
    data class RelayEnvelope(
        val messageId: String,
        val ttl: Int = 3,
        val hopCount: Int = 0,
        val maxHops: Int = 3,
        val payload: P2pPacket,
    ) : P2pPacket
}
