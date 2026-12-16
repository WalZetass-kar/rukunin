package id.rukunin.android.core.common

import java.math.BigDecimal
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.util.Locale

/**
 * Formatter dan utilitas nominal Rupiah berbasis integer sen / BigDecimal
 * untuk mencegah pembulatan floating-point (konvensi kontrak backend Rukunin).
 */
object MoneyFormatter {
    private val idLocale = Locale("id", "ID")
    private val symbols = DecimalFormatSymbols(idLocale).apply {
        groupingSeparator = '.'
        decimalSeparator = ','
    }

    fun toSen(rawDecimal: String): Long {
        val cleaned = rawDecimal.trim()
        if (cleaned.isEmpty()) return 0L
        return try {
            BigDecimal(cleaned).movePointRight(2).longValueExact()
        } catch (_: Exception) {
            0L
        }
    }

    fun fromSenToDecimalString(sen: Long): String {
        val sign = if (sen < 0) "-" else ""
        val abs = kotlin.math.abs(sen)
        val whole = abs / 100
        val frac = abs % 100
        return "$sign$whole.${frac.toString().padStart(2, '0')}"
    }

    fun formatIdr(rawDecimal: String, showPrefix: Boolean = true): String {
        val sen = toSen(rawDecimal)
        val isNegative = sen < 0
        val wholeRupiah = kotlin.math.abs(sen) / 100
        val formatter = DecimalFormat("#,##0", symbols)
        val formattedNumber = formatter.format(wholeRupiah)
        val prefix = if (showPrefix) "Rp " else ""
        val sign = if (isNegative) "-" else ""
        return "$sign$prefix$formattedNumber"
    }
}
