import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';

export const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');

const DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/;
const SAFE_UPLOAD_PATH_RE = /^\/uploads\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/;
const SAFE_HTTP_URL_RE = /^https?:\/\/[^\s"'<>]+$/i;

function sanitizeFolder(raw: string | undefined): string {
  const clean = (raw ?? 'general').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return clean || 'general';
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
        error: { code: 'IMAGE_TOO_LARGE', message: 'Ukuran file gambar maksimal 2 MB.' },
      });
      return;
    }

    const host = req.get('host') ?? '127.0.0.1:3000';
    const proto = req.get('x-forwarded-proto') ?? req.protocol ?? 'http';
    const publicBaseUrl = process.env.PUBLIC_APP_URL || `${proto}://${host}`;
    res.status(201).json({
      url,
      publicUrl: `${publicBaseUrl.replace(/\/$/, '')}${url}`,
    });
  } catch (error) {
    console.error('Image upload error:', error);
    res.status(500).json({
      error: { code: 'UPLOAD_FAILED', message: 'Gagal menyimpan file gambar.' },
    });
  }
});
