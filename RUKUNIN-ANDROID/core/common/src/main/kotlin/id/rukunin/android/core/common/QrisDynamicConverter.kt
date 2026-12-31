package id.rukunin.android.core.common

/**
 * EMVCo MPM / Bank Indonesia QRIS Static-to-Dynamic Converter & Validator.
 *
 * Strictly parses top-level EMVCo TLV entries and recalculates CRC-16/CCITT-FALSE
 * (polynomial 0x1021, init 0xFFFF) so merchant sub-tags are never corrupted.
 */
object QrisDynamicConverter {

    data class EmvTlvEntry(
        val tag: String,
        val value: String,
    )

    data class ParsedQrisInfo(
        val valid: Boolean,
        val error: String? = null,
        val raw: String = "",
        val payloadFormat: String = "",
        val pointOfInitiation: String? = null,
        val isDynamic: Boolean = false,
        val merchantName: String? = null,
        val merchantCity: String? = null,
        val currency: String? = null,
        val countryCode: String? = null,
        val amount: Long? = null,
        val nmid: String? = null,
        val crc: String = "",
    )

    data class NormalizedQris(
        val payload: String,
        val info: ParsedQrisInfo,
    )

    fun computeCrc16Ccitt(input: String): String {
        val bytes = input.toByteArray(Charsets.UTF_8)
        var crc = 0xFFFF
        for (b in bytes) {
            crc = crc xor ((b.toInt() and 0xFF) shl 8)
            repeat(8) {
                crc = if ((crc and 0x8000) != 0) {
                    ((crc shl 1) xor 0x1021) and 0xFFFF
                } else {
                    (crc shl 1) and 0xFFFF
                }
            }
        }
        return crc.toString(16).uppercase().padStart(4, '0')
    }

    fun parseEmvTlv(raw: String): List<EmvTlvEntry>? {
        val s = raw.trim()
        if (s.length < 8) return null
        val entries = mutableListOf<EmvTlvEntry>()
        var idx = 0
        while (idx < s.length) {
            if (idx + 4 > s.length) return null
            val tag = s.substring(idx, idx + 2)
            val lenStr = s.substring(idx + 2, idx + 4)
            if (!tag.all { it.isDigit() } || !lenStr.all { it.isDigit() }) return null
            val len = lenStr.toIntOrNull() ?: return null
            val valStart = idx + 4
            val valEnd = valStart + len
            if (valEnd > s.length) return null
            entries.add(EmvTlvEntry(tag = tag, value = s.substring(valStart, valEnd)))
            idx = valEnd
        }
        return entries.takeIf { it.isNotEmpty() }
    }

    fun serializeEmvTlv(entries: List<EmvTlvEntry>): String = buildString {
        for (entry in entries) {
            require(entry.value.length <= 99) { "Nilai tag EMV ${entry.tag} melebihi 99 karakter." }
            append(entry.tag)
            append(entry.value.length.toString().padStart(2, '0'))
            append(entry.value)
        }
    }

    private fun extractNmid(entries: List<EmvTlvEntry>): String? {
        val candidates = entries
            .filter { e ->
                val num = e.tag.toIntOrNull() ?: -1
                e.tag == "51" || num in 26..45
            }
            .sortedBy { if (it.tag == "51") 0 else 1 }

        for (entry in candidates) {
            val sub = parseEmvTlv(entry.value) ?: continue
            val gui = sub.firstOrNull { it.tag == "00" }?.value?.uppercase().orEmpty()
            val nmidSub = sub.firstOrNull { it.tag == "02" }?.value?.trim().orEmpty()
            if (nmidSub.isNotEmpty() && (gui.contains("QRIS") || nmidSub.startsWith("ID"))) {
                return nmidSub
            }
        }
        return null
    }

    fun validate(rawInput: String): ParsedQrisInfo {
        val raw = rawInput.replace("\r", "").replace("\n", "").trim()
        if (raw.length !in 32..512) {
            return ParsedQrisInfo(valid = false, error = "Panjang payload QRIS tidak valid.", raw = raw)
        }
        val entries = parseEmvTlv(raw)
            ?: return ParsedQrisInfo(valid = false, error = "Format TLV EMVCo QRIS tidak valid.", raw = raw)

        val formatEntry = entries.firstOrNull { it.tag == "00" }
        if (formatEntry?.value != "01") {
            return ParsedQrisInfo(valid = false, error = "Header QRIS (000201) tidak ditemukan.", raw = raw)
        }

        val lastEntry = entries.lastOrNull()
        if (lastEntry == null || lastEntry.tag != "63" || lastEntry.value.length != 4) {
            return ParsedQrisInfo(valid = false, error = "Checksum CRC-16 (tag 63) tidak valid.", raw = raw)
        }

        val bodyBeforeCrc = raw.substring(0, raw.length - 4)
        val expectedCrc = computeCrc16Ccitt(bodyBeforeCrc)
        val actualCrc = lastEntry.value.uppercase()
        if (actualCrc != expectedCrc) {
            return ParsedQrisInfo(
                valid = false,
                error = "Checksum CRC-16 QRIS tidak cocok ($actualCrc != $expectedCrc).",
                raw = raw,
            )
        }

        val countryCode = entries.firstOrNull { it.tag == "58" }?.value?.uppercase()
        val currency = entries.firstOrNull { it.tag == "53" }?.value
        val hasQrisMarker = raw.uppercase().contains("ID.CO.QRIS.WWW") || countryCode == "ID" || currency == "360"
        if (!hasQrisMarker) {
            return ParsedQrisInfo(valid = false, error = "QR Code bukan QRIS standar Indonesia.", raw = raw)
        }

        val poi = entries.firstOrNull { it.tag == "01" }?.value
        val merchantName = entries.firstOrNull { it.tag == "59" }?.value?.trim()?.takeIf { it.isNotEmpty() }
        val merchantCity = entries.firstOrNull { it.tag == "60" }?.value?.trim()?.takeIf { it.isNotEmpty() }
        val amountStr = entries.firstOrNull { it.tag == "54" }?.value
        val amountVal = amountStr?.toDoubleOrNull()?.toLong()

        return ParsedQrisInfo(
            valid = true,
            raw = raw,
            payloadFormat = formatEntry.value,
            pointOfInitiation = poi,
            isDynamic = poi == "12",
            merchantName = merchantName,
            merchantCity = merchantCity,
            currency = currency,
            countryCode = countryCode,
            amount = amountVal,
            nmid = extractNmid(entries),
            crc = actualCrc,
        )
    }

    fun normalizeStatic(rawInput: String): NormalizedQris? {
        val checked = validate(rawInput)
        if (!checked.valid) return null
        val entries = parseEmvTlv(checked.raw) ?: return null

        val next = mutableListOf<EmvTlvEntry>()
        var hasPoi = false
        for (entry in entries) {
            if (entry.tag == "54" || entry.tag == "63") continue
            if (entry.tag == "01") {
                next.add(EmvTlvEntry("01", "11"))
                hasPoi = true
            } else {
                next.add(entry)
            }
        }
        if (!hasPoi && next.isNotEmpty()) {
            next.add(1, EmvTlvEntry("01", "11"))
        }

        val body = "${serializeEmvTlv(next)}6304"
        val payload = "$body${computeCrc16Ccitt(body)}"
        val info = validate(payload)
        return if (info.valid) NormalizedQris(payload, info) else null
    }

    fun generateDynamic(basePayload: String, amountRupiah: Long): String? {
        if (amountRupiah < 1L || amountRupiah > 999_999_999L) return null
        val checked = validate(basePayload)
        if (!checked.valid) return null
        val entries = parseEmvTlv(checked.raw) ?: return null

        val filtered = mutableListOf<EmvTlvEntry>()
        var hasPoi = false
        for (entry in entries) {
            if (entry.tag == "54" || entry.tag == "63") continue
            if (entry.tag == "01") {
                filtered.add(EmvTlvEntry("01", "12"))
                hasPoi = true
            } else {
                filtered.add(entry)
            }
        }
        if (!hasPoi && filtered.isNotEmpty()) {
            filtered.add(1, EmvTlvEntry("01", "12"))
        }

        val idx53 = filtered.indexOfFirst { it.tag == "53" }
        val idx58 = filtered.indexOfFirst { it.tag == "58" }
        val insertIdx = when {
            idx53 >= 0 -> idx53 + 1
            idx58 >= 0 -> idx58
            else -> filtered.size
        }
        filtered.add(insertIdx, EmvTlvEntry("54", amountRupiah.toString()))

        val body = "${serializeEmvTlv(filtered)}6304"
        val dynamicPayload = "$body${computeCrc16Ccitt(body)}"
        return if (validate(dynamicPayload).valid) dynamicPayload else null
    }
}
