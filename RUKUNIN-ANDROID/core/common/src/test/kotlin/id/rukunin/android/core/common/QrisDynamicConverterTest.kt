package id.rukunin.android.core.common

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class QrisDynamicConverterTest {

    private fun buildSampleStaticQris(poi: String = "11", amount: String? = null): String {
        val entries = mutableListOf(
            QrisDynamicConverter.EmvTlvEntry("00", "01"),
            QrisDynamicConverter.EmvTlvEntry("01", poi),
            QrisDynamicConverter.EmvTlvEntry(
                "26",
                QrisDynamicConverter.serializeEmvTlv(
                    listOf(
                        QrisDynamicConverter.EmvTlvEntry("00", "ID.CO.BRI.WWW"),
                        QrisDynamicConverter.EmvTlvEntry("01", "9360000201021100123"),
                        QrisDynamicConverter.EmvTlvEntry("02", "ID1020012345678"),
                        QrisDynamicConverter.EmvTlvEntry("03", "UMI"),
                    ),
                ),
            ),
            QrisDynamicConverter.EmvTlvEntry(
                "51",
                QrisDynamicConverter.serializeEmvTlv(
                    listOf(
                        QrisDynamicConverter.EmvTlvEntry("00", "ID.CO.QRIS.WWW"),
                        QrisDynamicConverter.EmvTlvEntry("02", "ID1020012345678"),
                        QrisDynamicConverter.EmvTlvEntry("03", "UMI"),
                    ),
                ),
            ),
            QrisDynamicConverter.EmvTlvEntry("52", "8398"),
            QrisDynamicConverter.EmvTlvEntry("53", "360"),
        )
        if (amount != null) {
            entries.add(QrisDynamicConverter.EmvTlvEntry("54", amount))
        }
        entries.addAll(
            listOf(
                QrisDynamicConverter.EmvTlvEntry("58", "ID"),
                QrisDynamicConverter.EmvTlvEntry("59", "KAS RT 01 INDAH SARI"),
                QrisDynamicConverter.EmvTlvEntry("60", "PEKANBARU"),
                QrisDynamicConverter.EmvTlvEntry("61", "28281"),
            ),
        )
        val body = "${QrisDynamicConverter.serializeEmvTlv(entries)}6304"
        return "$body${QrisDynamicConverter.computeCrc16Ccitt(body)}"
    }

    @Test
    fun crc16StandardCheckValue() {
        assertEquals("29B1", QrisDynamicConverter.computeCrc16Ccitt("123456789"))
    }

    @Test
    fun staticToDynamicConversionPreservesMerchantTagsAndLocksAmount() {
        val staticQris = buildSampleStaticQris()
        val dynamicQris = QrisDynamicConverter.generateDynamic(staticQris, 50_000L)
        assertNotNull(dynamicQris)

        val info = QrisDynamicConverter.validate(dynamicQris!!)
        assertTrue(info.valid)
        assertTrue(info.isDynamic)
        assertEquals(50_000L, info.amount)
        assertEquals("KAS RT 01 INDAH SARI", info.merchantName)
        assertEquals("PEKANBARU", info.merchantCity)
        assertEquals("ID1020012345678", info.nmid)

        val tlv = QrisDynamicConverter.parseEmvTlv(dynamicQris)!!
        val tag26 = tlv.first { it.tag == "26" }
        assertTrue(tag26.value.contains("9360000201021100123"))
    }

    @Test
    fun normalizeDynamicBackToStaticAndRejectTampered() {
        val dyn = buildSampleStaticQris(poi = "12", amount = "25000")
        val normalized = QrisDynamicConverter.normalizeStatic(dyn)
        assertNotNull(normalized)
        assertFalse(normalized!!.info.isDynamic)
        assertNull(normalized.info.amount)

        val tampered = dyn.dropLast(1) + if (dyn.endsWith("0")) "1" else "0"
        assertFalse(QrisDynamicConverter.validate(tampered).valid)
        assertNull(QrisDynamicConverter.generateDynamic(dyn, 0L))
    }
}
