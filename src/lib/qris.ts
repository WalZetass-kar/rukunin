/**
 * EMVCo MPM / Bank Indonesia QRIS Static-to-Dynamic Converter & Validator.
 *
 * Implements strict TLV parsing and CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF)
 * so merchant sub-tags are never corrupted and generated dynamic QRIS payloads
 * are always 100% spec-compliant across Indonesian banks & e-wallets.
 */

export interface EmvTlvEntry {
  tag: string;
  value: string;
}

export interface ParsedQrisInfo {
  valid: boolean;
  error?: string;
  raw: string;
  payloadFormat: string;
  pointOfInitiation: string | null; // '11' = static, '12' = dynamic
  isDynamic: boolean;
  merchantName: string | null;
  merchantCity: string | null;
  currency: string | null;
  countryCode: string | null;
  amount: number | null;
  nmid: string | null;
  crc: string;
}

const utf8Encoder = new TextEncoder();

/**
 * Computes EMVCo CRC-16/CCITT-FALSE (polynomial 0x1021, initial value 0xFFFF, no reflection, xorOut 0x0000).
 */
export function computeCrc16Ccitt(input: string): string {
  const bytes = utf8Encoder.encode(input);
  let crc = 0xffff;

  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Parses a flat EMVCo TLV string into ordered entries.
 * Returns null if the string has malformed tag/length/value boundaries.
 */
export function parseEmvTlv(raw: string): EmvTlvEntry[] | null {
  const s = raw.trim();
  if (s.length < 8) return null;

  const entries: EmvTlvEntry[] = [];
  let idx = 0;

  while (idx < s.length) {
    if (idx + 4 > s.length) return null;
    const tag = s.slice(idx, idx + 2);
    const lenStr = s.slice(idx + 2, idx + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lenStr)) return null;

    const len = parseInt(lenStr, 10);
    const valStart = idx + 4;
    const valEnd = valStart + len;
    if (valEnd > s.length) return null;

    entries.push({ tag, value: s.slice(valStart, valEnd) });
    idx = valEnd;
  }

  return entries.length > 0 ? entries : null;
}

export function serializeEmvTlv(entries: EmvTlvEntry[]): string {
  return entries
    .map(({ tag, value }) => {
      const len = String(value.length).padStart(2, '0');
      if (value.length > 99) {
        throw new Error(`Nilai tag EMV ${tag} melebihi 99 karakter.`);
      }
      return `${tag}${len}${value}`;
    })
    .join('');
}

function extractNmid(entries: EmvTlvEntry[]): string | null {
  // Tag 51 is the national QRIS repository (ID.CO.QRIS.WWW), sub-tag 02 holds NMID.
  // Fallback to merchant account tags 26..45 sub-tag 02 if tag 51 is absent.
  const candidates = entries.filter((e) => {
    const num = parseInt(e.tag, 10);
    return e.tag === '51' || (num >= 26 && num <= 45);
  });

  candidates.sort((a, b) => (a.tag === '51' ? -1 : b.tag === '51' ? 1 : 0));

  for (const entry of candidates) {
    const sub = parseEmvTlv(entry.value);
    if (!sub) continue;
    const gui = sub.find((s) => s.tag === '00')?.value.toUpperCase() ?? '';
    const nmidSub = sub.find((s) => s.tag === '02')?.value.trim();
    if (nmidSub && (gui.includes('QRIS') || nmidSub.startsWith('ID'))) {
      return nmidSub;
    }
  }
  return null;
}

/**
 * Validates an EMVCo QRIS payload (structure, Indonesia QRIS markers, and CRC-16 checksum).
 */
export function validateQrisPayload(rawInput: string): ParsedQrisInfo {
  const raw = rawInput.replace(/[\r\n]+/g, '').trim();
  const invalid = (error: string): ParsedQrisInfo => ({
    valid: false,
    error,
    raw,
    payloadFormat: '',
    pointOfInitiation: null,
    isDynamic: false,
    merchantName: null,
    merchantCity: null,
    currency: null,
    countryCode: null,
    amount: null,
    nmid: null,
    crc: '',
  });

  if (raw.length < 32 || raw.length > 512) {
    return invalid('Panjang payload QRIS tidak valid.');
  }

  const entries = parseEmvTlv(raw);
  if (!entries) {
    return invalid('Format TLV EMVCo QRIS tidak valid.');
  }

  const formatEntry = entries.find((e) => e.tag === '00');
  if (!formatEntry || formatEntry.value !== '01') {
    return invalid('Header Payload Format Indicator QRIS (000201) tidak ditemukan.');
  }

  const lastEntry = entries[entries.length - 1];
  if (!lastEntry || lastEntry.tag !== '63' || lastEntry.value.length !== 4) {
    return invalid('Checksum CRC-16 (tag 63) tidak valid.');
  }

  const bodyBeforeCrcValue = raw.slice(0, raw.length - 4);
  const expectedCrc = computeCrc16Ccitt(bodyBeforeCrcValue);
  const actualCrc = lastEntry.value.toUpperCase();
  if (actualCrc !== expectedCrc) {
    return invalid(`Checksum CRC-16 QRIS tidak cocok (seharusnya ${expectedCrc}, terbaca ${actualCrc}).`);
  }

  const countryCode = entries.find((e) => e.tag === '58')?.value.toUpperCase() ?? null;
  const currency = entries.find((e) => e.tag === '53')?.value ?? null;
  const hasQrisMarker =
    raw.toUpperCase().includes('ID.CO.QRIS.WWW') ||
    countryCode === 'ID' ||
    currency === '360';
  if (!hasQrisMarker) {
    return invalid('QR Code ini bukan QRIS standar Indonesia (EMVCo ID).');
  }

  const poi = entries.find((e) => e.tag === '01')?.value ?? null;
  const merchantName = entries.find((e) => e.tag === '59')?.value.trim() || null;
  const merchantCity = entries.find((e) => e.tag === '60')?.value.trim() || null;
  const amountEntry = entries.find((e) => e.tag === '54')?.value ?? null;
  const parsedAmount = amountEntry && /^\d+(\.\d+)?$/.test(amountEntry) ? Number(amountEntry) : null;

  return {
    valid: true,
    raw,
    payloadFormat: formatEntry.value,
    pointOfInitiation: poi,
    isDynamic: poi === '12',
    merchantName,
    merchantCity,
    currency,
    countryCode,
    amount: parsedAmount,
    nmid: extractNmid(entries),
    crc: actualCrc,
  };
}

/**
 * Normalizes any valid QRIS payload into a clean static base QRIS (tag 01=11, without tag 54, valid CRC).
 * Useful before persisting into the database so dynamic QR generation always starts from a clean base.
 */
export function normalizeStaticQris(rawInput: string): { payload: string; info: ParsedQrisInfo } | null {
  const checked = validateQrisPayload(rawInput);
  if (!checked.valid) return null;

  const entries = parseEmvTlv(checked.raw);
  if (!entries) return null;

  const nextEntries: EmvTlvEntry[] = [];
  let hasPoi = false;

  for (const entry of entries) {
    if (entry.tag === '54' || entry.tag === '63') continue;
    if (entry.tag === '01') {
      nextEntries.push({ tag: '01', value: '11' });
      hasPoi = true;
    } else {
      nextEntries.push(entry);
    }
  }

  if (!hasPoi && nextEntries.length > 0) {
    nextEntries.splice(1, 0, { tag: '01', value: '11' });
  }

  const body = `${serializeEmvTlv(nextEntries)}6304`;
  const crc = computeCrc16Ccitt(body);
  const payload = `${body}${crc}`;
  const info = validateQrisPayload(payload);
  return info.valid ? { payload, info } : null;
}

/**
 * Converts a valid static (or existing) QRIS payload into a Dynamic QRIS payload
 * with the exact transaction amount locked in Tag 54 and recalculated CRC-16 in Tag 63.
 */
export function generateDynamicQris(basePayload: string, amountRupiah: number): string | null {
  const rounded = Math.round(Number(amountRupiah));
  if (!Number.isFinite(rounded) || rounded < 1 || rounded > 999_999_999) {
    return null;
  }

  const checked = validateQrisPayload(basePayload);
  if (!checked.valid) return null;

  const entries = parseEmvTlv(checked.raw);
  if (!entries) return null;

  const amountStr = String(rounded);
  const filtered: EmvTlvEntry[] = [];
  let hasPoi = false;

  for (const entry of entries) {
    if (entry.tag === '54' || entry.tag === '63') continue;
    if (entry.tag === '01') {
      filtered.push({ tag: '01', value: '12' });
      hasPoi = true;
    } else {
      filtered.push(entry);
    }
  }

  if (!hasPoi && filtered.length > 0) {
    filtered.splice(1, 0, { tag: '01', value: '12' });
  }

  // Canonical EMVCo order: place Tag 54 immediately after Tag 53 (or before Tag 55/58)
  const insertAfter53 = filtered.findIndex((e) => e.tag === '53');
  const insertBefore58 = filtered.findIndex((e) => e.tag === '58');
  const insertIdx =
    insertAfter53 >= 0
      ? insertAfter53 + 1
      : insertBefore58 >= 0
        ? insertBefore58
        : filtered.length;

  filtered.splice(insertIdx, 0, { tag: '54', value: amountStr });

  const body = `${serializeEmvTlv(filtered)}6304`;
  const crc = computeCrc16Ccitt(body);
  const dynamicPayload = `${body}${crc}`;

  const verified = validateQrisPayload(dynamicPayload);
  return verified.valid ? dynamicPayload : null;
}
