import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildOfficialLetterNumber, generateVerifyCode, LETTER_TYPE_META } from './letterRoutes.ts';
import { buildHouseholdVoterScopeKey } from './pollRoutes.ts';

describe('Community features core helpers (#1-#8)', () => {
  it('generates standardized Indonesian RT letter numbers with Roman month', () => {
    const num = buildOfficialLetterNumber(7, 'domisili', new Date(2026, 11, 26));
    assert.equal(num, '007/SRT-RT/DOM/XII/2026');

    const sktm = buildOfficialLetterNumber(12, 'sktm', new Date(2026, 0, 5));
    assert.equal(sktm, '012/SRT-RT/SKTM/I/2026');
    assert.ok(LETTER_TYPE_META.usaha.formalTitle.includes('USAHA'));
  });

  it('generates cryptographically unique RRT verify codes', () => {
    const a = generateVerifyCode();
    const b = generateVerifyCode();
    assert.match(a, /^RRT-[A-F0-9]{12}$/);
    assert.match(b, /^RRT-[A-F0-9]{12}$/);
    assert.notEqual(a, b);
  });

  it('enforces 1-household-1-vote scope key when resident belongs to a household', () => {
    const residentA = buildHouseholdVoterScopeKey('hh-uuid-101', 'user-1');
    const residentB = buildHouseholdVoterScopeKey('hh-uuid-101', 'user-2');
    const residentOtherHouse = buildHouseholdVoterScopeKey('hh-uuid-202', 'user-3');
    const unlinkedUser = buildHouseholdVoterScopeKey(null, 'user-4');

    assert.equal(residentA, residentB);
    assert.notEqual(residentA, residentOtherHouse);
    assert.equal(unlinkedUser, 'usr:user-4');
  });
});
