import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { checkRateLimit, getClientIp, resolvePublicBaseUrl } from './security.ts';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');

const DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/;
const SAFE_UPLOAD_PATH_RE = /^\/uploads\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/;
const SAFE_HTTP_URL_RE = /^https?:\/\/[^\s"'<>]+$/i;
const ALLOWED_UPLOAD_FOLDERS = new Set([
  'general',
  'payments',
  'expenses',
  'qris',
  'news',
  'mockups',
  'reports',
  'guests',
  'inventory',
  'signatures',
  'rt-logos',
]);

function sanitizeFolder(raw: string | undefined): string {
  const clean = (raw ?? 'general').replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase().slice(0, 48);
  return ALLOWED_UPLOAD_FOLDERS.has(clean) ? clean : 'general';
}

function hasValidImageMagicBytes(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === 'png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (ext === 'jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === 'webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export function saveDataUrlToUploadUrl(dataUrl: string, folder = 'general'): string | null {
  const trimmed = dataUrl.trim();
  const match = DATA_URL_RE.exec(trimmed);
  if (!match) return null;

  const extRaw = match[1].toLowerCase();
  const ext = extRaw === 'jpeg' ? 'jpg' : extRaw;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    return null;
  }
  if (!hasValidImageMagicBytes(buffer, ext)) {
    return null;
  }

  const safeFolder = sanitizeFolder(folder);
  const targetDir = path.join(UPLOADS_DIR, safeFolder);
  fs.mkdirSync(targetDir, { recursive: true });

  const fileName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  fs.writeFileSync(path.join(targetDir, fileName), buffer);
  return `/uploads/${safeFolder}/${fileName}`;
}

export function resolveAndNormalizeImageInput(
  val: unknown,
  folder = 'general',
  maxDataUrlLength = 1_500_000,
): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;

  if (SAFE_UPLOAD_PATH_RE.test(trimmed) && !trimmed.includes('..')) {
    return trimmed;
  }
  if (trimmed.length <= 1000 && SAFE_HTTP_URL_RE.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.length <= maxDataUrlLength && DATA_URL_RE.test(trimmed)) {
    return saveDataUrlToUploadUrl(trimmed, folder);
  }
  return null;
}

export const uploadRouter = express.Router();

uploadRouter.post('/image', requireAuth, (req: AuthRequest, res) => {
  try {
    const userId = req.dbUser!.id;
    const ip = getClientIp(req);
    if (!checkRateLimit(`upload:${userId}:${ip}`, 30, 10 * 60_000)) {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Terlalu banyak unggahan gambar. Coba lagi beberapa menit lagi.' },
      });
      return;
    }

    const { dataUrl, folder } = req.body ?? {};
    if (typeof dataUrl !== 'string' || !DATA_URL_RE.test(dataUrl.trim())) {
      res.status(400).json({
        error: { code: 'INVALID_IMAGE', message: 'Format gambar harus PNG, JPG, atau WebP (Data URL valid).' },
      });
      return;
    }

    const url = saveDataUrlToUploadUrl(dataUrl, typeof folder === 'string' ? folder : 'general');
    if (!url) {
      res.status(400).json({
        error: { code: 'IMAGE_INVALID_OR_TOO_LARGE', message: 'File gambar tidak valid (header rusak) atau melebihi 2 MB.' },
      });
      return;
    }

    const publicBaseUrl = resolvePublicBaseUrl(req);
    res.status(201).json({
      url,
      publicUrl: `${publicBaseUrl}${url}`,
    });
  } catch (error) {
    console.error('Image upload error:', error);
    res.status(500).json({
      error: { code: 'UPLOAD_FAILED', message: 'Gagal menyimpan file gambar.' },
    });
  }
});
