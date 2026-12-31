import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCrc16Ccitt,
  generateDynamicQris,
  normalizeStaticQris,
  parseEmvTlv,
  serializeEmvTlv,
  validateQrisPayload,
} from './qris.ts';

function buildSampleStaticQris(overrides?: Partial<{ poi: string; amount: string; merchantName: string }>): string {
  const entries = [
    { tag: '00', value: '01' },
    { tag: '01', value: overrides?.poi ?? '11' },
    {
      tag: '26',
      value: serializeEmvTlv([
        { tag: '00', value: 'ID.CO.BRI.WWW' },
        { tag: '01', value: '9360000201021100123' }, // Deliberately contains '010211' to prove TLV safety
        { tag: '02', value: 'ID1020012345678' },
        { tag: '03', value: 'UMI' },
      ]),
    },
    {
      tag: '51',
      value: serializeEmvTlv([
        { tag: '00', value: 'ID.CO.QRIS.WWW' },
        { tag: '02', value: 'ID1020012345678' },
        { tag: '03', value: 'UMI' },
      ]),
    },
    { tag: '52', value: '8398' },
    { tag: '53', value: '360' },
  ];
  if (overrides?.amount) {
    entries.push({ tag: '54', value: overrides.amount });
  }
  entries.push(
    { tag: '58', value: 'ID' },
    { tag: '59', value: overrides?.merchantName ?? 'KAS RT 01 INDAH SARI' },
    { tag: '60', value: 'PEKANBARU' },
    { tag: '61', value: '28281' },
  );
  const body = `${serializeEmvTlv(entries)}6304`;
  return `${body}${computeCrc16Ccitt(body)}`;
}

describe('EMVCo QRIS Static-to-Dynamic Converter', () => {
  it('computes standard CRC-16/CCITT-FALSE check value for "123456789"', () => {
    assert.equal(computeCrc16Ccitt('123456789'), '29B1');
  });

  it('validates a real static QRIS payload and extracts merchant metadata', () => {
    const sample = buildSampleStaticQris();
    const info = validateQrisPayload(sample);
    assert.equal(info.valid, true);
    assert.equal(info.isDynamic, false);
    assert.equal(info.merchantName, 'KAS RT 01 INDAH SARI');
    assert.equal(info.merchantCity, 'PEKANBARU');
    assert.equal(info.nmid, 'ID1020012345678');
    assert.equal(info.amount, null);
  });

  it('converts static QRIS to dynamic QRIS without corrupting merchant account containing "010211"', () => {
    const staticQris = buildSampleStaticQris();
    const dynamicQris = generateDynamicQris(staticQris, 50000);
    assert.ok(dynamicQris);

    const parsed = validateQrisPayload(dynamicQris);
    assert.equal(parsed.valid, true);
    assert.equal(parsed.isDynamic, true);
    assert.equal(parsed.pointOfInitiation, '12');
    assert.equal(parsed.amount, 50000);
    assert.equal(parsed.merchantName, 'KAS RT 01 INDAH SARI');

    const topTlv = parseEmvTlv(dynamicQris)!;
    const tag26 = topTlv.find((e) => e.tag === '26')!;
    assert.ok(tag26.value.includes('9360000201021100123'));

    const idx53 = topTlv.findIndex((e) => e.tag === '53');
    const idx54 = topTlv.findIndex((e) => e.tag === '54');
    const idx58 = topTlv.findIndex((e) => e.tag === '58');
    assert.equal(idx54, idx53 + 1);
    assert.ok(idx54 < idx58);
  });

  it('normalizes an already-dynamic QRIS back to clean static base and regenerates with new amount', () => {
    const preDynamic = buildSampleStaticQris({ poi: '12', amount: '25000' });
    const normalized = normalizeStaticQris(preDynamic);
    assert.ok(normalized);
    assert.equal(normalized.info.isDynamic, false);
    assert.equal(normalized.info.amount, null);

    const updated = generateDynamicQris(normalized.payload, 100000);
    assert.ok(updated);
    const info = validateQrisPayload(updated);
    assert.equal(info.valid, true);
    assert.equal(info.isDynamic, true);
    assert.equal(info.amount, 100000);
  });

  it('rejects tampered CRC or invalid amounts', () => {
    const valid = buildSampleStaticQris();
    const tampered = `${valid.slice(0, -1)}${valid.endsWith('0') ? '1' : '0'}`;
    assert.equal(validateQrisPayload(tampered).valid, false);
    assert.equal(generateDynamicQris(valid, 0), null);
    assert.equal(generateDynamicQris(valid, -5000), null);
    assert.equal(generateDynamicQris('https://google.com', 50000), null);
  });
});
