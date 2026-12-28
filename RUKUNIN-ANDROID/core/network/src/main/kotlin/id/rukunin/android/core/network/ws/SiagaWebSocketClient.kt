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
import java.util.concurrent.atomic.AtomicLong
import javax.inject.Inject
import javax.inject.Named
import javax.inject.Singleton
import kotlin.math.min

sealed interface SiagaWsEvent {
    data class AuthOk(val onlineCount: Int) : SiagaWsEvent
    data class PttGranted(
        val sessionId: String,
        val clientSessionId: String,
        val channelId: String,
        val maxDurationSec: Int,
    ) : SiagaWsEvent
    data class PttDenied(
        val channelId: String,
        val clientSessionId: String,
        val reason: String,
        val currentSpeakerName: String?,
    ) : SiagaWsEvent
    data class PttStarted(
        val sessionId: String,
        val clientSessionId: String,
        val channelId: String,
        val groupId: String,
        val speakerUserId: String,
        val speakerName: String,
        val priority: String,
        val maxDurationSec: Int,
    ) : SiagaWsEvent
    data class PttAudioChunk(
        val packetId: String,
        val sessionId: String,
        val channelId: String,
        val speakerUserId: String,
        val speakerName: String,
        val mimeType: String,
        val chunkBase64: String,
        val seq: Int,
    ) : SiagaWsEvent
    data class PttStopped(
        val sessionId: String,
        val clientSessionId: String,
        val channelId: String,
        val speakerUserId: String,
        val reason: String,
    ) : SiagaWsEvent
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
    private val socketLock = Any()
    private val connectionGen = AtomicLong(0L)

    private var activeSocket: WebSocket? = null
    private var pingJob: Job? = null
    private var reconnectJob: Job? = null
    private var currentDeviceUuid: String? = null
    private var reconnectAttempt: Int = 0

    @Volatile
    private var shouldMaintainConnection: Boolean = false

    private val _isConnected = MutableStateFlow(false)
    val isConnected: StateFlow<Boolean> = _isConnected.asStateFlow()

    private val _events = MutableSharedFlow<SiagaWsEvent>(extraBufferCapacity = 128)
    val events: SharedFlow<SiagaWsEvent> = _events.asSharedFlow()

    fun connect(deviceUuid: String) {
        val gen: Long
        synchronized(socketLock) {
            currentDeviceUuid = deviceUuid
            shouldMaintainConnection = true
            reconnectJob?.cancel()
            reconnectJob = null
            if (activeSocket != null) {
                SafeLogger.d(TAG, "WS connect skipped: active socket already exists")
                return
            }
            gen = connectionGen.incrementAndGet()
            val req = Request.Builder().url(wsBaseUrl).build()
            SafeLogger.d(TAG, "Opening Siaga WS gen=$gen")
            activeSocket = okHttpClient.newWebSocket(
                req,
                object : WebSocketListener() {
                    override fun onOpen(webSocket: WebSocket, response: Response) {
                        if (!isCurrentSocket(webSocket, gen)) {
                            webSocket.close(1000, "Superseded socket")
                            return
                        }
                        val token = sessionVault.readAuthTokenBlocking()
                        val tenantId = sessionVault.readActiveTenantIdBlocking()
                        if (token.isNullOrBlank()) {
                            SafeLogger.w(TAG, "WS gen=$gen missing auth token; closing")
                            webSocket.close(4003, "Missing token")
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
                        if (!isCurrentSocket(webSocket, gen)) return
                        parseAndEmit(text, gen)
                    }

                    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                        SafeLogger.d(TAG, "WS gen=$gen closing code=$code reason=$reason")
                        cleanupSocket(webSocket, gen, allowReconnect = code != 4003)
                    }

                    override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                        cleanupSocket(webSocket, gen, allowReconnect = code != 4003)
                    }

                    override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                        SafeLogger.w(TAG, "WS gen=$gen failure: ${t.message}")
                        cleanupSocket(webSocket, gen, allowReconnect = true)
                    }
                },
            )
        }
    }

    fun disconnect() {
        val toClose: WebSocket?
        synchronized(socketLock) {
            shouldMaintainConnection = false
            connectionGen.incrementAndGet()
            reconnectAttempt = 0
            reconnectJob?.cancel()
            reconnectJob = null
            pingJob?.cancel()
            pingJob = null
            toClose = activeSocket
            activeSocket = null
        }
        toClose?.close(1000, "Client disconnect")
        _isConnected.value = false
        SafeLogger.d(TAG, "Siaga WS disconnected by client")
    }

    fun requestPttFloor(groupId: String, channelId: String, priority: String, clientSessionId: String): Boolean =
        sendEvent(
            "ptt.request",
            buildJsonObject {
                put("group_id", groupId)
                put("channel_id", channelId)
                put("priority", priority)
                put("client_session_id", clientSessionId)
            },
        )

    fun sendPttAudioChunk(
        channelId: String,
        mimeType: String,
        base64Chunk: String,
        seq: Int,
        packetId: String,
        clientSessionId: String,
    ): Boolean =
        sendEvent(
            "ptt.audio_chunk",
            buildJsonObject {
                put("packet_id", packetId)
                put("client_session_id", clientSessionId)
                put("channel_id", channelId)
                put("mime_type", mimeType)
                put("chunk", base64Chunk)
                put("seq", seq)
            },
        )

    fun stopPtt(channelId: String, clientSessionId: String = ""): Boolean =
        sendEvent(
            "ptt.stopped",
            buildJsonObject {
                put("channel_id", channelId)
                if (clientSessionId.isNotBlank()) {
                    put("client_session_id", clientSessionId)
                }
            },
        )

    private fun isCurrentSocket(ws: WebSocket, gen: Long): Boolean =
        synchronized(socketLock) { activeSocket === ws && connectionGen.get() == gen }

    private fun sendEvent(event: String, data: JsonObject): Boolean {
        val ws = synchronized(socketLock) { activeSocket } ?: return false
        val envelope = buildJsonObject {
            put("event", event)
            put("data", data)
        }
        return ws.send(envelope.toString())
    }

    private fun parseAndEmit(raw: String, gen: Long) {
        val obj = runCatching { json.parseToJsonElement(raw).jsonObject }.getOrNull() ?: return
        val event = obj["event"]?.jsonPrimitive?.content ?: return
        val data = obj["data"]?.jsonObject ?: buildJsonObject {}
        val envelopeEventId = obj["event_id"]?.jsonPrimitive?.content.orEmpty()

        when (event) {
            "auth.ok" -> {
                synchronized(socketLock) {
                    if (connectionGen.get() != gen) return
                    reconnectAttempt = 0
                }
                _isConnected.value = true
                startHeartbeat(gen)
                SafeLogger.d(TAG, "WS gen=$gen authenticated")
                val onlineCount = data["online_users"]?.let { runCatching { it.toString().length }.getOrDefault(0) } ?: 0
                _events.tryEmit(SiagaWsEvent.AuthOk(onlineCount))
            }
            "ptt.granted" -> _events.tryEmit(
                SiagaWsEvent.PttGranted(
                    sessionId = data.str("ptt_session_id"),
                    clientSessionId = data.str("client_session_id"),
                    channelId = data.str("channel_id"),
                    maxDurationSec = data["max_duration_sec"]?.jsonPrimitive?.intOrNull ?: 30,
                ),
            )
            "ptt.denied" -> _events.tryEmit(
                SiagaWsEvent.PttDenied(
                    channelId = data.str("channel_id"),
                    clientSessionId = data.str("client_session_id"),
                    reason = data.str("reason").ifEmpty { "CHANNEL_BUSY" },
                    currentSpeakerName = data["current_speaker_name"]?.jsonPrimitive?.content,
                ),
            )
            "ptt.started" -> _events.tryEmit(
                SiagaWsEvent.PttStarted(
                    sessionId = data.str("ptt_session_id"),
                    clientSessionId = data.str("client_session_id"),
                    channelId = data.str("channel_id"),
                    groupId = data.str("group_id"),
                    speakerUserId = data.str("speaker_user_id"),
                    speakerName = data.str("speaker_name"),
                    priority = data.str("priority").ifEmpty { "normal" },
                    maxDurationSec = data["max_duration_sec"]?.jsonPrimitive?.intOrNull ?: 30,
                ),
            )
            "ptt.audio_chunk" -> {
                val seq = data["seq"]?.jsonPrimitive?.intOrNull ?: 0
                val sessionId = data.str("ptt_session_id")
                val channelId = data.str("channel_id")
                val speakerUserId = data.str("speaker_user_id")
                val packetId = data.str("packet_id")
                    .ifBlank { envelopeEventId }
                    .ifBlank { "$sessionId:$channelId:$speakerUserId:$seq" }
                _events.tryEmit(
                    SiagaWsEvent.PttAudioChunk(
                        packetId = packetId,
                        sessionId = sessionId,
                        channelId = channelId,
                        speakerUserId = speakerUserId,
                        speakerName = data.str("speaker_name"),
                        mimeType = data.str("mime_type"),
                        chunkBase64 = data.str("chunk"),
                        seq = seq,
                    ),
                )
            }
            "ptt.stopped" -> _events.tryEmit(
                SiagaWsEvent.PttStopped(
                    sessionId = data.str("ptt_session_id"),
                    clientSessionId = data.str("client_session_id"),
                    channelId = data.str("channel_id"),
                    speakerUserId = data.str("speaker_user_id"),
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

    private fun startHeartbeat(gen: Long) {
        synchronized(socketLock) {
            pingJob?.cancel()
            pingJob = scope.launch {
                while (isActive && _isConnected.value && connectionGen.get() == gen) {
                    delay(25_000L)
                    if (connectionGen.get() != gen) break
                    sendEvent("ping", buildJsonObject {})
                }
            }
        }
    }

    private fun cleanupSocket(ws: WebSocket, gen: Long, allowReconnect: Boolean) {
        val shouldScheduleReconnect: Boolean
        val delayMs: Long
        val uuid: String?

        synchronized(socketLock) {
            // Ignore stale callbacks from superseded sockets so they never cancel active connections
            if (activeSocket !== ws && connectionGen.get() != gen) {
                return
            }
            if (activeSocket === ws) {
                activeSocket = null
            }
            pingJob?.cancel()
            pingJob = null
            _isConnected.value = false

            if (!allowReconnect) {
                shouldMaintainConnection = false
            }
            shouldScheduleReconnect = allowReconnect && shouldMaintainConnection
            uuid = currentDeviceUuid
            reconnectAttempt += 1
            delayMs = min(15_000L, 2_000L * (1L shl min(3, reconnectAttempt - 1)))
            if (shouldScheduleReconnect && !uuid.isNullOrBlank()) {
                reconnectJob?.cancel()
                reconnectJob = scope.launch {
                    SafeLogger.d(TAG, "Scheduling WS reconnect in ${delayMs}ms (attempt=$reconnectAttempt)")
                    delay(delayMs)
                    if (shouldMaintainConnection) {
                        connect(uuid)
                    }
                }
            }
        }
    }

    private fun JsonObject.str(key: String): String =
        this[key]?.jsonPrimitive?.content.orEmpty()

    companion object {
        private const val TAG = "SiagaWS"
    }
}
