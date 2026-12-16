package id.rukunin.android.core.p2p

import java.util.Collections
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class BridgeRelayEngine @Inject constructor() {

    private val seenMessageIds = Collections.synchronizedSet(
        object : LinkedHashSet<String>() {
            override fun add(element: String): Boolean {
                if (size >= MAX_DEDUP_CACHE) {
                    val it = iterator()
                    if (it.hasNext()) {
                        it.next()
                        it.remove()
                    }
                }
                return super.add(element)
            }
        },
    )

    fun markSeenIfNew(messageId: String): Boolean {
        if (messageId.isBlank()) return false
        return seenMessageIds.add(messageId)
    }

    fun nextHopEnvelopeOrNull(envelope: P2pPacket.RelayEnvelope): P2pPacket.RelayEnvelope? {
        if (envelope.ttl <= 1 || envelope.hopCount >= envelope.maxHops) {
            return null
        }
        return envelope.copy(
            hopCount = envelope.hopCount + 1,
            ttl = envelope.ttl - 1,
        )
    }

    companion object {
        private const val MAX_DEDUP_CACHE = 500
    }
}
