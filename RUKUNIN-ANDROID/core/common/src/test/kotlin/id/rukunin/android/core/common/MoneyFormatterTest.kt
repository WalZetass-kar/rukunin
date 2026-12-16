package id.rukunin.android.core.common

import org.junit.Assert.assertEquals
import org.junit.Test

class MoneyFormatterTest {
    @Test
    fun `toSen and fromSen handle decimals accurately without float drift`() {
        assertEquals(5000000L, MoneyFormatter.toSen("50000.00"))
        assertEquals(12345L, MoneyFormatter.toSen("123.45"))
        assertEquals("50000.00", MoneyFormatter.fromSenToDecimalString(5000000L))
        assertEquals("Rp 150.000", MoneyFormatter.formatIdr("150000.00"))
    }
}
