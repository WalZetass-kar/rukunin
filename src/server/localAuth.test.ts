import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, signLocalToken, verifyLocalToken, verifyPassword } from './localAuth.ts';

describe('Local PostgreSQL auth crypto & tokens', () => {
  it('hashes and verifies passwords with scrypt timing-safe check', () => {
    const hash = hashPassword('rahasia123');
    assert.equal(verifyPassword('rahasia123', hash), true);
    assert.equal(verifyPassword('salah', hash), false);
    assert.equal(verifyPassword('rahasia123', 'malformed'), false);
  });

  it('signs and verifies local HMAC tokens and rejects tampered or expired tokens', () => {
    const token = signLocalToken({
      id: 'user-1',
      uid: 'local:user-1',
      email: 'warga@rukunin.local',
    });
    const decoded = verifyLocalToken(token);
    assert.ok(decoded);
    assert.equal(decoded?.sub, 'user-1');
    assert.equal(decoded?.email, 'warga@rukunin.local');

    assert.equal(verifyLocalToken(`${token}tamper`), null);
    assert.equal(verifyLocalToken('not-a-local-token'), null);

    const expired = signLocalToken(
      { id: 'user-1', uid: 'local:user-1', email: 'warga@rukunin.local' },
      -10,
    );
    assert.equal(verifyLocalToken(expired), null);
  });
});
