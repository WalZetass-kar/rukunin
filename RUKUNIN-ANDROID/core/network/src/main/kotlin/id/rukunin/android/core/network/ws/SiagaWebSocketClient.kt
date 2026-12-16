package id.rukunin.android.core.network.ws

import id.rukunin.android.core.security.SafeLogger
import id.rukunin.android.core.security.SessionVault
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import javax.inject.Inject
import javax.inject.Named
import javax.inject.Singleton

sealed interface SiagaWsEvent {
    data class AuthOk(val onlineCount: Int) : SiagaWsEvent
    data class PttGranted(val sessionId: String, val channelId: String, val maxDurationSec: Int) : SiagaWsEvent
    data class PttDenied(val channelId: String, val reason: String, val currentSpeakerName: String?) : SiagaWsEvent
    data class PttStarted(val sessionId: String, val channelId: String, val groupId: String, val speakerUserId: String, val speakerName: String, val priority: String, val maxDurationSec: Int) : SiagaWsEvent
    data class PttAudioChunk(val channelId: String, val speakerUserId: String, val speakerName: String, val mimeType: String, val chunkBase64: String, val seq: Int) : SiagaWsEvent
    data class PttStopped(val channelId: String, val reason: String) : SiagaWsEvent
    data class ChatMessage(val groupId: String) : SiagaWsEvent
    data class SosTriggered(val sosId: String, val title: String, val senderName: String) : SiagaWsEvent
    data class SosUpdated(val sosId: String) : SiagaWsEvent
    data class LocationUpdated(val groupId: String) : SiagaWsEvent
    data object MemberStatusChanged : SiagaWsEvent
    data object PresenceChanged : SiagaWsEvent
    data class AnnouncementCreated(
        val id: String,
        val title: String,
        val category: String,
        val body: String,
    ) : SiagaWsEvent
}

@Singleton
class SiagaWebSocketClient @Inject constructor(
    @Named("wsBaseUrl") private val wsBaseUrl: String,
    private val okHttpClient: OkHttpClient,
    private val sessionVault: SessionVault,
    private val json: Json,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var activeSocket: WebSocket? = null
    private var pingJob: Job? = null
    private var reconnectJob: Job? = null
    private var currentDeviceUuid: String? = null
    @Volatile
    private var shouldMaintainConnection: Boolean = false

    private val _isConnected = MutableStateFlow(false)
    val isConnected: StateFlow<Boolean> = _isConnected.asStateFlow()

    private val _events = MutableSharedFlow<SiagaWsEvent>(extraBufferCapacity = 128)
    val events: SharedFlow<SiagaWsEvent> = _events.asSharedFlow()

    fun connect(deviceUuid: String) {
        currentDeviceUuid = deviceUuid
        shouldMaintainConnection = true
        reconnectJob?.cancel()
        if (activeSocket != null) return

        val req = Request.Builder().url(wsBaseUrl).build()
        activeSocket = okHttpClient.newWebSocket(
            req,
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    val token = sessionVault.readAuthTokenBlocking()
                    val tenantId = sessionVault.readActiveTenantIdBlocking()
                    if (token.isNullOrBlank()) {
                        webSocket.close(4001, "Missing token")
                        return
                    }
                    val authPayload = buildJsonObject {
                        put("event", "auth")
                        put(
                            "data",
                            buildJsonObject {
                                put("token", token)
                                if (!tenantId.isNullOrBlank()) put("tenant_id", tenantId)
                                put("device_uuid", deviceUuid)
                            },
                        )
                    }
                    webSocket.send(authPayload.toString())
                }

                override fun onMessage(webSocket: WebSocket, text: String) {
                    parseAndEmit(text)
                }

                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                    cleanupSocket(webSocket)
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    SafeLogger.w("SiagaWS", "WS failure: ${t.message}")
                    cleanupSocket(webSocket)
                }
            },
        )
    }

    fun disconnect() {
        shouldMaintainConnection = false
        reconnectJob?.cancel()
        reconnectJob = null
        pingJob?.cancel()
        pingJob = null
        activeSocket?.close(1000, "Client disconnect")
        activeSocket = null
        _isConnected.value = false
    }

    fun requestPttFloor(groupId: String, channelId: String, priority: String, clientSessionId: String) {
        sendEvent(
            "ptt.request",
            buildJsonObject {
                put("group_id", groupId)
                put("channel_id", channelId)
                put("priority", priority)
                put("client_session_id", clientSessionId)
            },
        )
    }

    fun sendPttAudioChunk(channelId: String, mimeType: String, base64Chunk: String, seq: Int) {
        sendEvent(
            "ptt.audio_chunk",
            buildJsonObject {
                put("channel_id", channelId)
                put("mime_type", mimeType)
                put("chunk", base64Chunk)
                put("seq", seq)
            },
        )
    }

    fun stopPtt(channelId: String) {
        sendEvent(
            "ptt.stopped",
            buildJsonObject {
                put("channel_id", channelId)
            },
        )
    }

    private fun sendEvent(event: String, data: JsonObject) {
        val ws = activeSocket ?: return
        val envelope = buildJsonObject {
            put("event", event)
            put("data", data)
        }
        ws.send(envelope.toString())
    }

    private fun parseAndEmit(raw: String) {
        val obj = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull() ?: return
        val event = obj["event"]?.jsonPrimitive?.content ?: return
        val data = obj["data"]?.jsonObject ?: buildJsonObject {}

        when (event) {
            "auth.ok" -> {
                _isConnected.value = true
                startHeartbeat()
                val onlineCount = data["online_users"]?.let { runCatching { it.toString().length }.getOrDefault(0) } ?: 0
                _events.tryEmit(SiagaWsEvent.AuthOk(onlineCount))
            }
            "ptt.granted" -> _events.tryEmit(
                SiagaWsEvent.PttGranted(
                    sessionId = data.str("ptt_session_id"),
                    channelId = data.str("channel_id"),
                    maxDurationSec = data["max_duration_sec"]?.jsonPrimitive?.intOrNull ?: 30,
                ),
            )
            "ptt.denied" -> _events.tryEmit(
                SiagaWsEvent.PttDenied(
                    channelId = data.str("channel_id"),
                    reason = data.str("reason").ifEmpty { "CHANNEL_BUSY" },
                    currentSpeakerName = data["current_speaker_name"]?.jsonPrimitive?.content,
                ),
            )
            "ptt.started" -> _events.tryEmit(
                SiagaWsEvent.PttStarted(
                    sessionId = data.str("ptt_session_id"),
                    channelId = data.str("channel_id"),
                    groupId = data.str("group_id"),
                    speakerUserId = data.str("speaker_user_id"),
                    speakerName = data.str("speaker_name"),
                    priority = data.str("priority").ifEmpty { "normal" },
                    maxDurationSec = data["max_duration_sec"]?.jsonPrimitive?.intOrNull ?: 30,
                ),
            )
            "ptt.audio_chunk" -> _events.tryEmit(
                SiagaWsEvent.PttAudioChunk(
                    channelId = data.str("channel_id"),
                    speakerUserId = data.str("speaker_user_id"),
                    speakerName = data.str("speaker_name"),
                    mimeType = data.str("mime_type"),
                    chunkBase64 = data.str("chunk"),
                    seq = data["seq"]?.jsonPrimitive?.intOrNull ?: 0,
                ),
            )
            "ptt.stopped" -> _events.tryEmit(
                SiagaWsEvent.PttStopped(
                    channelId = data.str("channel_id"),
                    reason = data.str("termination_reason").ifEmpty { "released" },
                ),
            )
            "chat.message" -> _events.tryEmit(SiagaWsEvent.ChatMessage(data.str("groupId")))
            "sos.triggered" -> _events.tryEmit(
                SiagaWsEvent.SosTriggered(
                    sosId = data.str("id"),
                    title = data.str("title").ifEmpty { "Darurat Lingkungan" },
                    senderName = data.str("senderName").ifEmpty { "Warga" },
                ),
            )
            "sos.acknowledged", "sos.escalated", "sos.resolved" -> _events.tryEmit(
                SiagaWsEvent.SosUpdated(data.str("sos_alert_id")),
            )
            "location.updated" -> _events.tryEmit(SiagaWsEvent.LocationUpdated(data.str("group_id")))
            "member.status_changed" -> _events.tryEmit(SiagaWsEvent.MemberStatusChanged)
            "device.connected", "device.disconnected" -> _events.tryEmit(SiagaWsEvent.PresenceChanged)
            "announcement.created" -> _events.tryEmit(
                SiagaWsEvent.AnnouncementCreated(
                    id = data.str("id"),
                    title = data.str("title").ifEmpty { "Pengumuman Baru RT" },
                    category = data.str("category"),
                    body = data.str("body"),
                ),
            )
        }
    }

    private fun startHeartbeat() {
        pingJob?.cancel()
        pingJob = scope.launch {
            while (isActive && _isConnected.value) {
                delay(25_000L)
                sendEvent("ping", buildJsonObject {})
            }
        }
    }

    private fun cleanupSocket(ws: WebSocket) {
        if (activeSocket == ws) {
            activeSocket = null
        }
        pingJob?.cancel()
        pingJob = null
        _isConnected.value = false
        if (shouldMaintainConnection) {
            val uuid = currentDeviceUuid ?: return
            reconnectJob?.cancel()
            reconnectJob = scope.launch {
                delay(3_500L)
                if (shouldMaintainConnection && activeSocket == null) {
                    connect(uuid)
                }
            }
        }
    }

    private fun JsonObject.str(key: String): String =
        this[key]?.jsonPrimitive?.content.orEmpty()
}
