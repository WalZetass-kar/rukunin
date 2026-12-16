package id.rukunin.android.domain.model

enum class ConnectivityMode(val labelId: String, val isOnlineCapable: Boolean) {
    ONLINE_FULL("Online (Server + Realtime)", true),
    ONLINE_DEGRADED("Online (REST Aktif • WS Reconnecting)", true),
    OFFLINE_P2P_LOCAL("Lokal Wi-Fi Direct / BLE", false),
    OFFLINE_BRIDGE_AVAILABLE("Bridge / Relay Tersedia", false),
    OFFLINE_ISOLATED("Offline — Tanpa Jalur Keluar", false),
}

data class ConnectivitySnapshot(
    val mode: ConnectivityMode,
    val hasValidatedInternet: Boolean,
    val wsConnected: Boolean = false,
    val nearbyPeerCount: Int = 0,
    val bridgeAvailable: Boolean = false,
)
