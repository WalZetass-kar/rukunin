import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { pool } from '../db/index.ts';
import { requireAuth, requirePlatformAdmin, type AuthRequest } from '../middleware/auth.ts';
import { UPLOADS_DIR } from './uploadRoutes.ts';
import { checkRateLimit, getClientIp, resolvePublicBaseUrl } from './security.ts';

export const APK_UPLOAD_DIR = path.join(UPLOADS_DIR, 'apk');
const CONFIG_FILE_PATH = path.resolve(process.cwd(), 'data', 'android-app-config.json');
const MAX_APK_SIZE_BYTES = 150 * 1024 * 1024; // 150 MB
const SAFE_HTTP_URL_RE = /^https?:\/\/[^\s"'<>]+$/i;
const SAFE_MOCKUP_IMAGE_RE = /^(\/assets\/app-mockups\/[a-zA-Z0-9._-]+|\/uploads\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+|https?:\/\/[^\s"'<>]+)$/i;
const KV_KEY = 'android_app_release_config';

export interface AndroidMockupScreen {
  imageUrl: string;
  label: string;
  caption: string;
}

export const DEFAULT_MOCKUP_SCREENS: AndroidMockupScreen[] = [
  {
    imageUrl: '/assets/app-mockups/screen-1-peta.webp',
    label: 'Peta Rumah Warga',
    caption: 'Cari nama, NIK, atau blok dan lihat pin lokasi rumah per RT.',
  },
  {
    imageUrl: '/assets/app-mockups/screen-2-beranda.webp',
    label: 'Beranda & Kas RT',
    caption: 'Pantau kas lingkungan, pemasukan, pengeluaran, dan menu cepat.',
  },
  {
    imageUrl: '/assets/app-mockups/screen-3-siaga.webp',
    label: 'RuangRT Siaga',
    caption: 'Walkie-Talkie Push-to-Talk dan tombol SOS darurat real-time.',
  },
];

export interface AndroidAppConfig {
  appName: string;
  versionName: string;
  versionCode: number;
  minAndroidVersion: string;
  releaseNotes: string;
  externalDownloadUrl: string | null;
  apkFileName: string | null;
  apkOriginalName: string | null;
  apkSizeBytes: number | null;
  apkSha256: string | null;
  apkUploadedAt: string | null;
  downloadCount: number;
  mockupScreens: AndroidMockupScreen[];
  popupEnabled: boolean;
  popupBadge: string;
  popupTitle: string;
  popupMessage: string;
  popupCtaLabel: string;
  popupSecondaryLabel: string;
  popupDelaySeconds: number;
  popupPosition: 'modal' | 'bottom_right';
  showOnlyOnMobile: boolean;
  updatedAt: string;
}

const DEFAULT_CONFIG: AndroidAppConfig = {
  appName: 'RuangRT Android',
  versionName: '1.0.0',
  versionCode: 1,
  minAndroidVersion: 'Android 8.0+',
  releaseNotes:
    'Walkie-Talkie PTT lebih jernih & bebas gema, tombol SOS darurat cepat, jadwal piket ronda, peta rumah warga, dan pembayaran iuran QRIS.',
  externalDownloadUrl: null,
  apkFileName: null,
  apkOriginalName: null,
  apkSizeBytes: null,
  apkSha256: null,
  apkUploadedAt: null,
  downloadCount: 0,
  mockupScreens: DEFAULT_MOCKUP_SCREENS,
  popupEnabled: true,
  popupBadge: 'Aplikasi Android Resmi',
  popupTitle: 'Pasang Aplikasi RuangRT di HP Anda',
  popupMessage:
    'Lebih cepat pantau iuran kas, jadwal ronda, Walkie-Talkie Siaga, dan peringatan SOS langsung dari ponsel Android.',
  popupCtaLabel: 'Unduh Aplikasi (.APK)',
  popupSecondaryLabel: 'Nanti Saja',
  popupDelaySeconds: 2,
  popupPosition: 'bottom_right',
  showOnlyOnMobile: false,
  updatedAt: new Date(0).toISOString(),
};

let cachedConfig: AndroidAppConfig | null = null;
let kvTableInitialized = false;

function normalizeMockupScreens(raw: unknown): AndroidMockupScreen[] {
  const input = Array.isArray(raw) ? raw : [];
  return DEFAULT_MOCKUP_SCREENS.map((fallback, idx) => {
    const item = (input[idx] ?? {}) as Partial<AndroidMockupScreen>;
    const rawUrl = typeof item.imageUrl === 'string' ? item.imageUrl.trim() : '';
    const safeUrl =
      rawUrl && !rawUrl.includes('..') && SAFE_MOCKUP_IMAGE_RE.test(rawUrl)
        ? rawUrl.slice(0, 1000)
        : fallback.imageUrl;
    return {
      imageUrl: safeUrl,
      label: String(item.label || fallback.label).trim().slice(0, 60) || fallback.label,
      caption: String(item.caption ?? fallback.caption).trim().slice(0, 160),
    };
  });
}

function normalizeConfig(raw: Partial<AndroidAppConfig> | null | undefined): AndroidAppConfig {
  const merged = { ...DEFAULT_CONFIG, ...(raw ?? {}) };
  return {
    appName: String(merged.appName || DEFAULT_CONFIG.appName).trim().slice(0, 80),
    versionName: String(merged.versionName || DEFAULT_CONFIG.versionName).trim().slice(0, 40),
    versionCode: Number.isFinite(Number(merged.versionCode))
      ? Math.max(1, Math.min(999999, Math.floor(Number(merged.versionCode))))
      : 1,
    minAndroidVersion: String(merged.minAndroidVersion || DEFAULT_CONFIG.minAndroidVersion)
      .trim()
      .slice(0, 40),
    releaseNotes: String(merged.releaseNotes ?? '').trim().slice(0, 2000),
    externalDownloadUrl:
      typeof merged.externalDownloadUrl === 'string' &&
      SAFE_HTTP_URL_RE.test(merged.externalDownloadUrl.trim())
        ? merged.externalDownloadUrl.trim().slice(0, 1000)
        : null,
    apkFileName:
      typeof merged.apkFileName === 'string' && /^[a-zA-Z0-9._-]+\.apk$/i.test(merged.apkFileName)
        ? path.basename(merged.apkFileName)
        : null,
    apkOriginalName:
      typeof merged.apkOriginalName === 'string' && merged.apkOriginalName.trim()
        ? merged.apkOriginalName.trim().slice(0, 160)
        : null,
    apkSizeBytes:
      typeof merged.apkSizeBytes === 'number' && Number.isFinite(merged.apkSizeBytes) && merged.apkSizeBytes > 0
        ? Math.floor(merged.apkSizeBytes)
        : null,
    apkSha256:
      typeof merged.apkSha256 === 'string' && /^[a-f0-9]{64}$/i.test(merged.apkSha256)
        ? merged.apkSha256.toLowerCase()
        : null,
    apkUploadedAt:
      typeof merged.apkUploadedAt === 'string' && merged.apkUploadedAt.trim()
        ? merged.apkUploadedAt
        : null,
    downloadCount:
      typeof merged.downloadCount === 'number' && Number.isFinite(merged.downloadCount) && merged.downloadCount >= 0
        ? Math.floor(merged.downloadCount)
        : 0,
    mockupScreens: normalizeMockupScreens(merged.mockupScreens),
    popupEnabled: Boolean(merged.popupEnabled),
    popupBadge: String(merged.popupBadge || DEFAULT_CONFIG.popupBadge).trim().slice(0, 60),
    popupTitle: String(merged.popupTitle || DEFAULT_CONFIG.popupTitle).trim().slice(0, 120),
    popupMessage: String(merged.popupMessage || DEFAULT_CONFIG.popupMessage).trim().slice(0, 500),
    popupCtaLabel: String(merged.popupCtaLabel || DEFAULT_CONFIG.popupCtaLabel).trim().slice(0, 60),
    popupSecondaryLabel: String(merged.popupSecondaryLabel || DEFAULT_CONFIG.popupSecondaryLabel)
      .trim()
      .slice(0, 40),
    popupDelaySeconds: Number.isFinite(Number(merged.popupDelaySeconds))
      ? Math.max(0, Math.min(30, Math.floor(Number(merged.popupDelaySeconds))))
      : DEFAULT_CONFIG.popupDelaySeconds,
    popupPosition: merged.popupPosition === 'modal' ? 'modal' : 'bottom_right',
    showOnlyOnMobile: Boolean(merged.showOnlyOnMobile),
    updatedAt:
      typeof merged.updatedAt === 'string' && merged.updatedAt.trim()
        ? merged.updatedAt
        : new Date().toISOString(),
  };
}

async function ensureKvTable() {
  if (kvTableInitialized) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS platform_kv_config (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    kvTableInitialized = true;
  } catch {
    // Database might not be connected in offline/unit-test environments; local file store still works.
  }
}

export async function loadAndroidAppConfig(): Promise<AndroidAppConfig> {
  if (cachedConfig) return cachedConfig;

  try {
    if (fs.existsSync(CONFIG_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE_PATH, 'utf8')) as Partial<AndroidAppConfig>;
      cachedConfig = normalizeConfig(parsed);
      return cachedConfig;
    }
  } catch (err) {
    console.warn('[android-app] Gagal membaca config lokal, mencoba fallback DB:', err);
  }

  try {
    await ensureKvTable();
    const res = await pool.query<{ value: Partial<AndroidAppConfig> }>(
      'SELECT value FROM platform_kv_config WHERE key = $1 LIMIT 1',
      [KV_KEY],
    );
    if (res.rows[0]?.value) {
      cachedConfig = normalizeConfig(res.rows[0].value);
      writeConfigFileAtomic(cachedConfig);
      return cachedConfig;
    }
  } catch {
    // Fallback to default config
  }

  cachedConfig = normalizeConfig(DEFAULT_CONFIG);
  return cachedConfig;
}

function writeConfigFileAtomic(config: AndroidAppConfig) {
  fs.mkdirSync(path.dirname(CONFIG_FILE_PATH), { recursive: true });
  const tmp = `${CONFIG_FILE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(config, null, 2), 'utf8');
  fs.renameSync(tmp, CONFIG_FILE_PATH);
}

export async function saveAndroidAppConfig(next: AndroidAppConfig): Promise<AndroidAppConfig> {
  const normalized = normalizeConfig({ ...next, updatedAt: new Date().toISOString() });
  cachedConfig = normalized;
  writeConfigFileAtomic(normalized);

  try {
    await ensureKvTable();
    await pool.query(
      `INSERT INTO platform_kv_config (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [KV_KEY, JSON.stringify(normalized)],
    );
  } catch {
    // Non-fatal: local JSON config already persisted safely
  }

  return normalized;
}

export function resolveApkDiskPath(apkFileName: string | null): string | null {
  if (!apkFileName) return null;
  const safeBase = path.basename(apkFileName);
  if (!/^[a-zA-Z0-9._-]+\.apk$/i.test(safeBase)) return null;
  const fullPath = path.resolve(APK_UPLOAD_DIR, safeBase);
  const resolvedRoot = path.resolve(APK_UPLOAD_DIR);
  if (!fullPath.startsWith(`${resolvedRoot}${path.sep}`)) return null;
  return fs.existsSync(fullPath) ? fullPath : null;
}

export function isValidApkZipMagic(buf: Buffer): boolean {
  return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
}

function buildPublicPayload(config: AndroidAppConfig, req: express.Request) {
  const localPath = resolveApkDiskPath(config.apkFileName);
  const hasLocalApk = Boolean(localPath);
  const hasExternalUrl = Boolean(config.externalDownloadUrl);
  const hasApk = hasLocalApk || hasExternalUrl;
  const baseUrl = resolvePublicBaseUrl(req);
  const downloadPath = '/api/v1/public/android-app/download';
  const downloadUrl = hasApk ? downloadPath : null;
  const absoluteDownloadUrl = hasApk ? `${baseUrl}${downloadPath}` : null;

  return {
    appName: config.appName,
    versionName: config.versionName,
    versionCode: config.versionCode,
    minAndroidVersion: config.minAndroidVersion,
    releaseNotes: config.releaseNotes,
    hasApk,
    sourceType: hasLocalApk ? 'uploaded_apk' : hasExternalUrl ? 'external_url' : 'none',
    apkOriginalName: config.apkOriginalName,
    apkSizeBytes: hasLocalApk ? config.apkSizeBytes : null,
    apkSha256: hasLocalApk ? config.apkSha256 : null,
    apkUploadedAt: config.apkUploadedAt,
    downloadCount: config.downloadCount,
    downloadUrl,
    absoluteDownloadUrl,
    mockupScreens: config.mockupScreens,
    popup: {
      enabled: config.popupEnabled,
      badge: config.popupBadge,
      title: config.popupTitle,
      message: config.popupMessage,
      ctaLabel: config.popupCtaLabel,
      secondaryLabel: config.popupSecondaryLabel,
      delaySeconds: config.popupDelaySeconds,
      position: config.popupPosition,
      showOnlyOnMobile: config.showOnlyOnMobile,
    },
    updatedAt: config.updatedAt,
  };
}

function sanitizeDownloadFilename(versionName: string): string {
  const cleanVer = versionName.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32) || 'latest';
  return `RuangRT-${cleanVer}.apk`;
}

// ============================================================
// PUBLIC ROUTER: /api/v1/public/android-app
// ============================================================
export const publicAndroidAppRouter = express.Router();

publicAndroidAppRouter.get('/android-app', async (req, res) => {
  try {
    const config = await loadAndroidAppConfig();
    res.setHeader('Cache-Control', 'no-cache');
    res.json({ app: buildPublicPayload(config, req) });
  } catch (err) {
    console.error('[android-app] Public info error:', err);
    res.status(500).json({ error: { code: 'ANDROID_APP_INFO_ERROR', message: 'Gagal memuat info aplikasi Android.' } });
  }
});

publicAndroidAppRouter.get('/android-app/download', async (req, res) => {
  try {
    const ip = getClientIp(req);
    if (!checkRateLimit(`apk-dl:${ip}`, 30, 10 * 60_000)) {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Terlalu banyak permintaan unduhan. Coba beberapa menit lagi.' },
      });
      return;
    }

    const config = await loadAndroidAppConfig();
    const diskPath = resolveApkDiskPath(config.apkFileName);

    if (diskPath) {
      const stat = fs.statSync(diskPath);
      const downloadName = sanitizeDownloadFilename(config.versionName);

      // Increment download counter without blocking the file stream
      void saveAndroidAppConfig({
        ...config,
        downloadCount: config.downloadCount + 1,
      }).catch(() => {});

      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=300');

      const stream = fs.createReadStream(diskPath);
      stream.on('error', (err) => {
        console.error('[android-app] Download stream error:', err);
        if (!res.headersSent) {
          res.status(500).end();
        } else {
          res.end();
        }
      });
      stream.pipe(res);
      return;
    }

    if (config.externalDownloadUrl && SAFE_HTTP_URL_RE.test(config.externalDownloadUrl)) {
      void saveAndroidAppConfig({
        ...config,
        downloadCount: config.downloadCount + 1,
      }).catch(() => {});
      res.redirect(302, config.externalDownloadUrl);
      return;
    }

    res.status(404).json({
      error: { code: 'APK_NOT_AVAILABLE', message: 'File aplikasi Android belum tersedia untuk diunduh.' },
    });
  } catch (err) {
    console.error('[android-app] Download error:', err);
    res.status(500).json({ error: { code: 'APK_DOWNLOAD_ERROR', message: 'Gagal mengunduh aplikasi Android.' } });
  }
});

// ============================================================
// SUPER ADMIN ROUTER: /api/v1/platform/android-app
// ============================================================
export const platformAndroidAppRouter = express.Router();
platformAndroidAppRouter.use(requireAuth, requirePlatformAdmin);

platformAndroidAppRouter.get('/', async (req: AuthRequest, res) => {
  try {
    const config = await loadAndroidAppConfig();
    const diskPath = resolveApkDiskPath(config.apkFileName);
    res.json({
      config,
      fileExists: Boolean(diskPath),
      publicApp: buildPublicPayload(config, req),
    });
  } catch (err) {
    console.error('[android-app] Admin get error:', err);
    res.status(500).json({ error: { code: 'ANDROID_APP_GET_ERROR', message: 'Gagal memuat pengaturan aplikasi Android.' } });
  }
});

platformAndroidAppRouter.patch('/', async (req: AuthRequest, res) => {
  try {
    const current = await loadAndroidAppConfig();
    const body = (req.body ?? {}) as Partial<AndroidAppConfig>;

    if (
      body.externalDownloadUrl !== undefined &&
      body.externalDownloadUrl !== null &&
      String(body.externalDownloadUrl).trim() !== '' &&
      !SAFE_HTTP_URL_RE.test(String(body.externalDownloadUrl).trim())
    ) {
      res.status(400).json({
        error: {
          code: 'INVALID_EXTERNAL_URL',
          message: 'URL unduhan eksternal harus diawali http:// atau https://.',
        },
      });
      return;
    }

    const updated = await saveAndroidAppConfig({
      ...current,
      appName: body.appName !== undefined ? String(body.appName) : current.appName,
      versionName: body.versionName !== undefined ? String(body.versionName) : current.versionName,
      versionCode: body.versionCode !== undefined ? Number(body.versionCode) : current.versionCode,
      minAndroidVersion:
        body.minAndroidVersion !== undefined ? String(body.minAndroidVersion) : current.minAndroidVersion,
      releaseNotes: body.releaseNotes !== undefined ? String(body.releaseNotes) : current.releaseNotes,
      externalDownloadUrl:
        body.externalDownloadUrl !== undefined
          ? String(body.externalDownloadUrl ?? '').trim() || null
          : current.externalDownloadUrl,
      mockupScreens:
        body.mockupScreens !== undefined
          ? normalizeMockupScreens(body.mockupScreens)
          : current.mockupScreens,
      popupEnabled: body.popupEnabled !== undefined ? Boolean(body.popupEnabled) : current.popupEnabled,
      popupBadge: body.popupBadge !== undefined ? String(body.popupBadge) : current.popupBadge,
      popupTitle: body.popupTitle !== undefined ? String(body.popupTitle) : current.popupTitle,
      popupMessage: body.popupMessage !== undefined ? String(body.popupMessage) : current.popupMessage,
      popupCtaLabel: body.popupCtaLabel !== undefined ? String(body.popupCtaLabel) : current.popupCtaLabel,
      popupSecondaryLabel:
        body.popupSecondaryLabel !== undefined
          ? String(body.popupSecondaryLabel)
          : current.popupSecondaryLabel,
      popupDelaySeconds:
        body.popupDelaySeconds !== undefined ? Number(body.popupDelaySeconds) : current.popupDelaySeconds,
      popupPosition:
        body.popupPosition === 'modal' || body.popupPosition === 'bottom_right'
          ? body.popupPosition
          : current.popupPosition,
      showOnlyOnMobile:
        body.showOnlyOnMobile !== undefined ? Boolean(body.showOnlyOnMobile) : current.showOnlyOnMobile,
    });

    res.json({
      config: updated,
      fileExists: Boolean(resolveApkDiskPath(updated.apkFileName)),
      publicApp: buildPublicPayload(updated, req),
    });
  } catch (err) {
    console.error('[android-app] Admin patch error:', err);
    res.status(500).json({ error: { code: 'ANDROID_APP_SAVE_ERROR', message: 'Gagal menyimpan pengaturan aplikasi Android.' } });
  }
});

// Stream raw binary APK directly to disk (supports up to 150 MB without RAM bloat)
platformAndroidAppRouter.post('/upload', async (req: AuthRequest, res) => {
  const contentLengthHeader = Number(req.headers['content-length'] ?? 0);
  if (contentLengthHeader > MAX_APK_SIZE_BYTES) {
    res.status(413).json({
      error: { code: 'APK_TOO_LARGE', message: 'Ukuran file APK maksimal 150 MB.' },
    });
    return;
  }

  const rawFileNameHeader = String(req.headers['x-apk-filename'] ?? 'ruangrt-android.apk');
  let decodedOriginalName = rawFileNameHeader;
  try {
    decodedOriginalName = decodeURIComponent(rawFileNameHeader);
  } catch {
    // Keep raw
  }
  decodedOriginalName = path.basename(decodedOriginalName).slice(0, 140);
  if (!decodedOriginalName.toLowerCase().endsWith('.apk')) {
    res.status(400).json({
      error: { code: 'INVALID_APK_EXTENSION', message: 'File yang diunggah harus berekstensi .apk.' },
    });
    return;
  }

  fs.mkdirSync(APK_UPLOAD_DIR, { recursive: true });
  const targetFileName = `ruangrt-${Date.now()}-${crypto.randomUUID().slice(0, 8)}.apk`;
  const tmpPath = path.join(APK_UPLOAD_DIR, `${targetFileName}.tmp`);
  const finalPath = path.join(APK_UPLOAD_DIR, targetFileName);

  const hash = crypto.createHash('sha256');
  const writeStream = fs.createWriteStream(tmpPath);

  let totalBytes = 0;
  let headerBytes = Buffer.alloc(0);
  let aborted = false;

  const cleanupTmp = () => {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore
    }
  };

  const fail = (status: number, code: string, message: string) => {
    if (aborted) return;
    aborted = true;
    writeStream.destroy();
    cleanupTmp();
    if (!res.headersSent) {
      res.status(status).json({ error: { code, message } });
    }
  };

  req.on('data', (chunk: Buffer) => {
    if (aborted) return;
    totalBytes += chunk.length;
    if (totalBytes > MAX_APK_SIZE_BYTES) {
      req.pause();
      fail(413, 'APK_TOO_LARGE', 'Ukuran file APK melebihi batas maksimal 150 MB.');
      return;
    }
    if (headerBytes.length < 4) {
      headerBytes = Buffer.concat([headerBytes, chunk]).subarray(0, 4);
      if (headerBytes.length >= 4 && !isValidApkZipMagic(headerBytes)) {
        req.pause();
        fail(400, 'INVALID_APK_BINARY', 'File bukan arsip APK Android yang valid (header ZIP tidak cocok).');
        return;
      }
    }
    hash.update(chunk);
    if (!writeStream.write(chunk)) {
      req.pause();
      writeStream.once('drain', () => {
        if (!aborted) req.resume();
      });
    }
  });

  req.on('aborted', () => {
    fail(499, 'UPLOAD_ABORTED', 'Unggahan APK dibatalkan.');
  });

  req.on('error', (err) => {
    console.error('[android-app] Upload request error:', err);
    fail(500, 'UPLOAD_STREAM_ERROR', 'Terjadi kesalahan jaringan saat mengunggah APK.');
  });

  writeStream.on('error', (err) => {
    console.error('[android-app] Write stream error:', err);
    fail(500, 'DISK_WRITE_ERROR', 'Gagal menyimpan file APK ke penyimpanan server.');
  });

  req.on('end', () => {
    if (aborted) return;
    if (totalBytes < 1024 || !isValidApkZipMagic(headerBytes)) {
      fail(400, 'INVALID_APK_BINARY', 'File APK kosong atau tidak valid.');
      return;
    }

    writeStream.end(async () => {
      if (aborted) return;
      try {
        const current = await loadAndroidAppConfig();
        const previousDiskPath = resolveApkDiskPath(current.apkFileName);

        fs.renameSync(tmpPath, finalPath);

        const versionHeader = String(req.headers['x-apk-version'] ?? '').trim();
        const versionCodeHeader = Number(req.headers['x-apk-version-code'] ?? 0);
        const nextVersionName = versionHeader || current.versionName;
        const nextVersionCode =
          Number.isFinite(versionCodeHeader) && versionCodeHeader > 0
            ? Math.floor(versionCodeHeader)
            : current.versionCode;

        const updated = await saveAndroidAppConfig({
          ...current,
          versionName: nextVersionName,
          versionCode: nextVersionCode,
          apkFileName: targetFileName,
          apkOriginalName: decodedOriginalName,
          apkSizeBytes: totalBytes,
          apkSha256: hash.digest('hex'),
          apkUploadedAt: new Date().toISOString(),
        });

        // Clean up older APK file so container storage does not bloat
        if (previousDiskPath && previousDiskPath !== finalPath && fs.existsSync(previousDiskPath)) {
          try {
            fs.unlinkSync(previousDiskPath);
          } catch {
            // non-fatal
          }
        }

        res.status(201).json({
          config: updated,
          fileExists: true,
          publicApp: buildPublicPayload(updated, req),
        });
      } catch (err) {
        console.error('[android-app] Finalize upload error:', err);
        cleanupTmp();
        if (!res.headersSent) {
          res.status(500).json({
            error: { code: 'APK_FINALIZE_ERROR', message: 'Gagal menyelesaikan penyimpanan APK.' },
          });
        }
      }
    });
  });
});

platformAndroidAppRouter.delete('/file', async (req: AuthRequest, res) => {
  try {
    const current = await loadAndroidAppConfig();
    const diskPath = resolveApkDiskPath(current.apkFileName);
    if (diskPath && fs.existsSync(diskPath)) {
      fs.unlinkSync(diskPath);
    }

    const updated = await saveAndroidAppConfig({
      ...current,
      apkFileName: null,
      apkOriginalName: null,
      apkSizeBytes: null,
      apkSha256: null,
      apkUploadedAt: null,
    });

    res.json({
      config: updated,
      fileExists: false,
      publicApp: buildPublicPayload(updated, req),
    });
  } catch (err) {
    console.error('[android-app] Delete APK error:', err);
    res.status(500).json({ error: { code: 'APK_DELETE_ERROR', message: 'Gagal menghapus file APK.' } });
  }
});

// Helper for tests to reset cache
export function __resetAndroidAppConfigCacheForTests() {
  cachedConfig = null;
}
