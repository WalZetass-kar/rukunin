import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildSafeOsmUrl, formatRelativeTimeId } from './types.ts';
import { formatRupiah } from '../../lib/format.ts';

describe('Siaga map & formatting helpers', () => {
  it('builds safe OpenStreetMap URLs only for valid coordinates', () => {
    assert.equal(
      buildSafeOsmUrl(-6.2, 106.816666),
      'https://www.openstreetmap.org/?mlat=-6.200000&mlon=106.816666#map=17/-6.200000/106.816666',
    );
    assert.equal(buildSafeOsmUrl(95, 106.8), null);
    assert.equal(buildSafeOsmUrl(-6.2, 181), null);
    assert.equal(buildSafeOsmUrl(Number.NaN, 106.8), null);
  });

  it('formats relative time in Indonesian safely', () => {
    assert.equal(formatRelativeTimeId(null), '-');
    assert.equal(formatRelativeTimeId('not-a-date'), '-');
    const nowIso = new Date().toISOString();
    assert.equal(formatRelativeTimeId(nowIso), 'baru saja');
  });

  it('formats Indonesian Rupiah without decimals', () => {
    const out = formatRupiah(50000);
    assert.match(out, /50\.000/);
    assert.equal(formatRupiah('invalid'), 'Rp 0');
  });
});
