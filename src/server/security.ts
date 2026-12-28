import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getAuthSecret } from './localAuth.ts';

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();
const MAX_RATE_BUCKETS = 10_000;
const MEDIA_COOKIE_NAME = 'ruangrt_media';

function pruneExpiredBuckets(now: number) {
  for (const [k, v] of rateBuckets.entries()) {
    if (now > v.resetAt) {
      rateBuckets.delete(k);
    }
  }
}

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (rateBuckets.size >= MAX_RATE_BUCKETS) {
    pruneExpiredBuckets(now);
    if (rateBuckets.size >= MAX_RATE_BUCKETS) {
      // Evict oldest entry when under heavy pressure so RAM stays bounded
      const firstKey = rateBuckets.keys().next().value;
      if (firstKey !== undefined) rateBuckets.delete(firstKey);
    }
  }

  const existing = rateBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

export function getClientIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '').slice(0, 64);
}

const SAFE_HOST_RE = /^[a-z0-9.-]+(:\d{1,5})?$/i;

export function isRequestHttps(req: Request): boolean {
  const fwd = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || fwd === 'https';
}

export function resolvePublicBaseUrl(req: Request): string {
  const configured = (process.env.PUBLIC_APP_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\/[^\s]+$/i.test(configured)) {
    return configured;
  }

  const rawHost = String(req.get('host') || '').trim();
  const allowedHostsEnv = (process.env.ALLOWED_HOSTS || '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  if (!rawHost || !SAFE_HOST_RE.test(rawHost)) {
    return 'http://127.0.0.1:3000';
  }
  if (allowedHostsEnv.length > 0 && !allowedHostsEnv.includes(rawHost.toLowerCase())) {
    return `https://${allowedHostsEnv[0]}`;
  }

  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(rawHost);
  const proto = isLocal && !isRequestHttps(req) ? 'http' : 'https';
  return `${proto}://${rawHost}`;
}

export function signMediaToken(userId: string, ttlSec = 60 * 60 * 24 * 7): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp, scope: 'media' }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(`media:${payload}`).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyMediaToken(token: string): boolean {
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!payload || !sig) return false;

  const expected = crypto.createHmac('sha256', getAuthSecret()).update(`media:${payload}`).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
      scope?: string;
    };
    return Boolean(parsed?.sub && parsed.scope === 'media' && typeof parsed.exp === 'number' && parsed.exp >= Date.now() / 1000);
  } catch {
    return false;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

export function setMediaAuthCookie(res: Response, req: Request, userId: string): void {
  const token = signMediaToken(userId);
  const secureAttr = isRequestHttps(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${MEDIA_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 7}${secureAttr}`,
  );
}

export function clearMediaAuthCookie(res: Response, req: Request): void {
  const secureAttr = isRequestHttps(req) ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `${MEDIA_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureAttr}`,
  );
}

export function getMediaCookieFromRequest(req: Request): string | null {
  return parseCookieHeader(req.headers.cookie, MEDIA_COOKIE_NAME);
}

export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), payment=(), usb=(), geolocation=(self), microphone=(self)');

  if (isRequestHttps(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  const isProd = process.env.NODE_ENV === 'production';
  const scriptSrc = isProd
    ? "'self' https://static.cloudflareinsights.com"
    : "'self' 'unsafe-inline' https://static.cloudflareinsights.com";
  const csp = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://*.tile.openstreetmap.org https:",
    "media-src 'self' data: blob:",
    "connect-src 'self' ws: wss: https://cloudflareinsights.com https://*.googleapis.com https://*.firebaseio.com https://securetoken.googleapis.com https://identitytoolkit.googleapis.com",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
  ].join('; ');
  res.setHeader('Content-Security-Policy', csp);

  next();
}
