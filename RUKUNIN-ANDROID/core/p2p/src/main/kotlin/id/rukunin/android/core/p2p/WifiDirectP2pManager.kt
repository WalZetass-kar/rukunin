package id.rukunin.android.core.p2p

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.wifi.p2p.WifiP2pConfig
import android.net.wifi.p2p.WifiP2pDevice
import android.net.wifi.p2p.WifiP2pManager
import android.os.Build
import android.os.Looper
import androidx.core.content.ContextCompat
import dagger.hilt.android.qualifiers.ApplicationContext
import id.rukunin.android.core.security.SafeLogger
import id.rukunin.android.domain.repository.ConnectionArbiter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class WifiDirectP2pManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val connectionArbiter: ConnectionArbiter,
    private val bridgeRelayEngine: BridgeRelayEngine,
    private val json: Json,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val manager: WifiP2pManager? by lazy {
        context.getSystemService(Context.WIFI_P2P_SERVICE) as? WifiP2pManager
    }
    private var channel: WifiP2pManager.Channel? = null
    private var receiverRegistered = false

    private val _peers = MutableStateFlow<List<P2pPeerInfo>>(emptyList())
    val peers: StateFlow<List<P2pPeerInfo>> = _peers.asStateFlow()

    private val _isDiscovering = MutableStateFlow(false)
    val isDiscovering: StateFlow<Boolean> = _isDiscovering.asStateFlow()

    private val _connectedPeerCount = MutableStateFlow(0)
    val connectedPeerCount: StateFlow<Int> = _connectedPeerCount.asStateFlow()

    private val _statusMessage = MutableStateFlow<String?>(null)
    val statusMessage: StateFlow<String?> = _statusMessage.asStateFlow()

    private val _incomingPackets = MutableSharedFlow<P2pPacket>(extraBufferCapacity = 128)
    val incomingPackets: SharedFlow<P2pPacket> = _incomingPackets.asSharedFlow()

    private var serverJob: Job? = null
    private var serverSocket: ServerSocket? = null
    private val activeWriters = CopyOnWriteArrayList<BufferedWriter>()

    private val receiver = object : BroadcastReceiver() {
        @SuppressLint("MissingPermission")
        override fun onReceive(ctx: Context?, intent: Intent?) {
            when (intent?.action) {
                WifiP2pManager.WIFI_P2P_PEERS_CHANGED_ACTION -> {
                    val mgr = manager ?: return
                    val ch = channel ?: return
                    if (!hasNearbyPermission()) return
                    mgr.requestPeers(ch) { list ->
                        _peers.value = list.deviceList.map { dev ->
                            P2pPeerInfo(
                                deviceAddress = dev.deviceAddress,
                                deviceName = dev.deviceName.ifBlank { "Perangkat Warga" },
                                isConnected = dev.status == WifiP2pDevice.CONNECTED,
                            )
                        }
                    }
                }
                WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION -> {
                    val mgr = manager ?: return
                    val ch = channel ?: return
                    mgr.requestConnectionInfo(ch) { info ->
                        if (info == null || !info.groupFormed) {
                            stopSockets()
                            return@requestConnectionInfo
                        }
                        if (info.isGroupOwner) {
                            startServerSocket()
                        } else {
                            val host = info.groupOwnerAddress?.hostAddress
                            if (!host.isNullOrBlank()) {
                                connectClientSocket(host)
                            }
                        }
                    }
                }
            }
        }
    }

    fun hasNearbyPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.NEARBY_WIFI_DEVICES) == PackageManager.PERMISSION_GRANTED
        } else {
            ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        }
    }

    fun ensureInitialized() {
        val mgr = manager ?: return
        if (channel == null) {
            channel = mgr.initialize(context, Looper.getMainLooper(), null)
        }
        if (!receiverRegistered) {
            val filter = IntentFilter().apply {
                addAction(WifiP2pManager.WIFI_P2P_STATE_CHANGED_ACTION)
                addAction(WifiP2pManager.WIFI_P2P_PEERS_CHANGED_ACTION)
                addAction(WifiP2pManager.WIFI_P2P_CONNECTION_CHANGED_ACTION)
            }
            ContextCompat.registerReceiver(context, receiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
            receiverRegistered = true
        }
    }

    @SuppressLint("MissingPermission")
    fun startDiscovery() {
        if (!hasNearbyPermission()) {
            _statusMessage.value = "Izin perangkat terdekat diperlukan untuk mode Wi-Fi Direct."
            return
        }
        ensureInitialized()
        val mgr = manager ?: run {
            _statusMessage.value = "Perangkat tidak mendukung Wi-Fi Direct."
            return
        }
        val ch = channel ?: return
        _isDiscovering.value = true
        _statusMessage.value = "Mencari perangkat warga terdekat..."
        mgr.discoverPeers(
            ch,
            object : WifiP2pManager.ActionListener {
                override fun onSuccess() {
                    _statusMessage.value = "Pencarian Wi-Fi Direct aktif."
                }
                override fun onFailure(reason: Int) {
                    _isDiscovering.value = false
                    _statusMessage.value = "Gagal memulai pencarian Wi-Fi Direct (kode $reason)."
                }
            },
        )
    }

    @SuppressLint("MissingPermission")
    fun connectToPeer(deviceAddress: String) {
        if (!hasNearbyPermission()) return
        ensureInitialized()
        val mgr = manager ?: return
        val ch = channel ?: return
        val config = WifiP2pConfig().apply {
            this.deviceAddress = deviceAddress
        }
        _statusMessage.value = "Menghubungkan ke perangkat..."
        mgr.connect(
            ch,
            config,
            object : WifiP2pManager.ActionListener {
                override fun onSuccess() {
                    _statusMessage.value = "Menunggu persetujuan koneksi Wi-Fi Direct..."
                }
                override fun onFailure(reason: Int) {
                    _statusMessage.value = "Gagal menghubungkan ke perangkat (kode $reason)."
                }
            },
        )
    }

    fun sendPacket(packet: P2pPacket): Boolean {
        if (activeWriters.isEmpty()) return false
        val wirePacket = when (packet) {
            is P2pPacket.ChatPacket -> P2pPacket.RelayEnvelope(
                messageId = "chat:${packet.clientMessageId}",
                payload = packet,
            )
            is P2pPacket.SosPacket -> P2pPacket.RelayEnvelope(
                messageId = "sos:${packet.clientSosId}",
                payload = packet,
            )
            else -> packet
        }
        if (wirePacket is P2pPacket.RelayEnvelope) {
            bridgeRelayEngine.markSeenIfNew(wirePacket.messageId)
        }
        val encoded = runCatching { json.encodeToString(wirePacket) }.getOrNull() ?: return false
        scope.launch {
            broadcastRawLine(encoded, excludeWriter = null)
        }
        return activeWriters.isNotEmpty()
    }

    private fun broadcastRawLine(encoded: String, excludeWriter: BufferedWriter?) {
        for (writer in activeWriters) {
            if (writer === excludeWriter) continue
            runCatching {
                synchronized(writer) {
                    writer.write(encoded)
                    writer.newLine()
                    writer.flush()
                }
            }.onFailure {
                activeWriters.remove(writer)
                updatePeerCount()
            }
        }
    }

    private fun startServerSocket() {
        if (serverJob?.isActive == true) return
        serverJob = scope.launch {
            runCatching {
                val srv = ServerSocket(P2P_PORT)
                serverSocket = srv
                _statusMessage.value = "Host P2P aktif — siap menerima koneksi warga."
                while (isActive && !srv.isClosed) {
                    val client = srv.accept()
                    launch { handleClientSocket(client) }
                }
            }.onFailure {
                SafeLogger.w("WifiDirectP2P", "Server socket closed: ${it.message}")
            }
        }
    }

    private fun connectClientSocket(hostIp: String) {
        if (serverJob?.isActive == true) return
        serverJob = scope.launch {
            runCatching {
                val socket = Socket()
                socket.connect(InetSocketAddress(hostIp, P2P_PORT), 5_000)
                _statusMessage.value = "Terhubung ke grup P2P lokal."
                handleClientSocket(socket)
            }.onFailure {
                SafeLogger.w("WifiDirectP2P", "Client socket failed: ${it.message}")
                _statusMessage.value = "Koneksi socket lokal terputus."
                stopSockets()
            }
        }
    }

    private suspend fun handleClientSocket(socket: Socket) {
        val writer = BufferedWriter(OutputStreamWriter(socket.getOutputStream(), Charsets.UTF_8))
        val reader = BufferedReader(InputStreamReader(socket.getInputStream(), Charsets.UTF_8))
        activeWriters.add(writer)
        updatePeerCount()
        try {
            while (scope.isActive && !socket.isClosed) {
                val line = reader.readLine() ?: break
                val packet = runCatching { json.decodeFromString<P2pPacket>(line) }.getOrNull() ?: continue
                if (packet is P2pPacket.RelayEnvelope) {
                    if (!bridgeRelayEngine.markSeenIfNew(packet.messageId)) continue
                    _incomingPackets.tryEmit(packet.payload)
                    val nextHop = bridgeRelayEngine.nextHopEnvelopeOrNull(packet)
                    if (nextHop != null) {
                        val forwarded = runCatching { json.encodeToString<P2pPacket>(nextHop) }.getOrNull()
                        if (forwarded != null) {
                            broadcastRawLine(forwarded, excludeWriter = writer)
                        }
                    }
                } else {
                    _incomingPackets.tryEmit(packet)
                }
            }
        } finally {
            activeWriters.remove(writer)
            runCatching { socket.close() }
            updatePeerCount()
        }
    }

    private fun stopSockets() {
        serverJob?.cancel()
        serverJob = null
        runCatching { serverSocket?.close() }
        serverSocket = null
        activeWriters.clear()
        updatePeerCount()
    }

    private fun updatePeerCount() {
        val count = activeWriters.size
        _connectedPeerCount.value = count
        connectionArbiter.reportLocalRadioState(nearbyPeers = count, bridgeAvailable = false)
    }

    companion object {
        const val P2P_PORT = 8988
    }
}
