import crypto from 'crypto';

const LOCAL_TOKEN_PREFIX = 'local.';
const DEFAULT_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

function getAuthSecret(): string {
  const envSecret = process.env['AUTH_SECRET']?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  // Deterministic local dev fallback derived from DB name so tokens survive dev restarts
  const seed = `${process.env['SQL_HOST'] ?? '127.0.0.1'}:${process.env['SQL_DB_NAME'] ?? 'rukunin'}:local-dev`;
  return crypto.createHash('sha256').update(seed).digest('hex');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface LocalTokenPayload {
  sub: string;
  uid: string;
  email: string;
  exp: number;
}

export function signLocalToken(
  user: { id: string; uid: string; email: string },
  ttlSec = DEFAULT_TTL_SEC,
): string {
  const payload: LocalTokenPayload = {
    sub: user.id,
    uid: user.uid,
    email: user.email,
    exp: Math.floor(Date.now() / 1000) + ttlSec,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');
  return `${LOCAL_TOKEN_PREFIX}${encoded}.${sig}`;
}

export function verifyLocalToken(token: string): LocalTokenPayload | null {
  if (!token.startsWith(LOCAL_TOKEN_PREFIX)) return null;
  const rest = token.slice(LOCAL_TOKEN_PREFIX.length);
  const dotIdx = rest.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = rest.slice(0, dotIdx);
  const sig = rest.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as LocalTokenPayload;
    if (!parsed?.sub || !parsed?.uid || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}
