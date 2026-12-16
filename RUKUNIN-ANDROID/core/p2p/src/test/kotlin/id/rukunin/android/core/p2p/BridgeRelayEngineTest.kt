package id.rukunin.android.core.p2p

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BridgeRelayEngineTest {

    @Test
    fun `dedup rejects duplicate messageId and decrements TTL across hops`() {
        val engine = BridgeRelayEngine()
        assertTrue(engine.markSeenIfNew("sos:101"))
        assertFalse(engine.markSeenIfNew("sos:101"))

        val env0 = P2pPacket.RelayEnvelope(
            messageId = "sos:101",
            ttl = 3,
            hopCount = 0,
            maxHops = 3,
            payload = P2pPacket.PttStopPacket("ch-1", "u-1"),
        )
        val hop1 = engine.nextHopEnvelopeOrNull(env0)
        assertNotNull(hop1)
        assertEquals(1, hop1!!.hopCount)
        assertEquals(2, hop1.ttl)

        val hop2 = engine.nextHopEnvelopeOrNull(hop1)
        assertNotNull(hop2)
        assertEquals(2, hop2!!.hopCount)
        assertEquals(1, hop2.ttl)

        val expired = engine.nextHopEnvelopeOrNull(hop2)
        assertNull(expired)
    }
}
