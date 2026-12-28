import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const LOCAL_TOKEN_PREFIX = 'local.';
const DEFAULT_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const AUTH_SECRET_FILE = path.resolve(process.cwd(), 'data', '.auth-secret');
const WEAK_SECRETS = new Set([
  'change_me',
  'change_me_to_random_secret',
  'secret',
  'dev-secret',
  'rukunin-secret',
]);

let cachedAuthSecret: string | null = null;

export function getAuthSecret(): string {
  if (cachedAuthSecret) return cachedAuthSecret;

  const envSecret = process.env['AUTH_SECRET']?.trim();
  if (envSecret && envSecret.length >= 16 && !WEAK_SECRETS.has(envSecret.toLowerCase())) {
    cachedAuthSecret = envSecret;
    return cachedAuthSecret;
  }

  // Persist a CSPRNG secret under data/.auth-secret (mode 0600) instead of any predictable fallback seed
  try {
    if (fs.existsSync(AUTH_SECRET_FILE)) {
      const stored = fs.readFileSync(AUTH_SECRET_FILE, 'utf8').trim();
      if (stored.length >= 32) {
        cachedAuthSecret = stored;
        return cachedAuthSecret;
      }
    }
    fs.mkdirSync(path.dirname(AUTH_SECRET_FILE), { recursive: true });
    const generated = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(AUTH_SECRET_FILE, `${generated}\n`, { mode: 0o600 });
    console.warn(
      '[SECURITY] AUTH_SECRET env tidak disetel atau terlalu lemah; secret acak CSPRNG dibuat dan disimpan di data/.auth-secret.',
    );
    cachedAuthSecret = generated;
    return cachedAuthSecret;
  } catch (err) {
    console.warn('[SECURITY] Gagal menulis data/.auth-secret, memakai secret ephemeral memori:', err);
    cachedAuthSecret = crypto.randomBytes(48).toString('hex');
    return cachedAuthSecret;
  }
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
