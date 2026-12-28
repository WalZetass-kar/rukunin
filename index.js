import 'dotenv/config';
import { execFileSync, spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || process.env.SERVER_PORT) || 3000;

let tunnelChild = null;
let tunnelRetryTimer = null;
let isShuttingDown = false;

function resolveCloudflaredAsset() {
  if (process.platform !== 'linux') return null;
  const map = {
    x64: 'cloudflared-linux-amd64',
    arm64: 'cloudflared-linux-arm64',
    arm: 'cloudflared-linux-arm',
    ia32: 'cloudflared-linux-386',
  };
  return map[process.arch] ?? null;
}

function findExistingCloudflared(localBinPath) {
  if (fs.existsSync(localBinPath)) {
    return localBinPath;
  }
  try {
    const systemPath = execFileSync('which', ['cloudflared'], { encoding: 'utf8' }).trim();
    if (systemPath) return systemPath;
  } catch {
    // Not installed globally; fallback to local download.
  }
  return null;
}

async function ensureCloudflaredBinary() {
  const binDir = path.join(__dirname, '.cloudflared');
  const localBinPath = path.join(binDir, 'cloudflared');
  const existing = findExistingCloudflared(localBinPath);
  if (existing) {
    if (existing === localBinPath) {
      fs.chmodSync(existing, 0o755);
    }
    return existing;
  }

  const asset = resolveCloudflaredAsset();
  if (!asset) {
    console.warn(`[tunnel] Auto-cloudflared dilewati (platform=${process.platform}, arch=${process.arch}).`);
    return null;
  }

  const url = `https://github.com/cloudflare/cloudflared/releases/latest/download/${asset}`;
  console.log(`[tunnel] Mengunduh cloudflared (${asset}) untuk HTTPS otomatis...`);

  const response = await fetch(url, { redirect: 'follow' });
  if (!response.ok) {
    throw new Error(`Gagal download cloudflared: HTTP ${response.status}`);
  }

  fs.mkdirSync(binDir, { recursive: true });
  const tmpPath = `${localBinPath}.tmp`;
  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(tmpPath, buffer);
  fs.chmodSync(tmpPath, 0o755);
  fs.renameSync(tmpPath, localBinPath);
  console.log('[tunnel] cloudflared berhasil dipasang.');
  return localBinPath;
}

async function startCloudflaredTunnel(attempt = 1) {
  const token = process.env.CLOUDFLARE_TUNNEL_TOKEN?.trim();
  const quickTunnelRequested = process.env.ENABLE_CLOUDFLARED_QUICK_TUNNEL === 'true';

  if (
    isShuttingDown ||
    process.env.DISABLE_CLOUDFLARED === 'true' ||
    (!token && !quickTunnelRequested)
  ) {
    return;
  }

  try {
    const binPath = await ensureCloudflaredBinary();
    if (!binPath || isShuttingDown) return;

    const args = token
      ? ['tunnel', '--no-autoupdate', 'run', '--token', token]
      : ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`];

    console.log(
      token
        ? '[tunnel] Menjalankan Cloudflare Named Tunnel (domain permanen)...'
        : `[tunnel] Menjalankan Cloudflare Quick Tunnel ke http://127.0.0.1:${PORT} (percobaan #${attempt})...`,
    );

    tunnelChild = spawn(binPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: process.env,
    });

    let printedBanner = false;
    let loggedConnected = false;
    let sawRateLimit = false;
    const handleChunk = (chunk) => {
      const text = chunk.toString('utf8');
      const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (match && !printedBanner) {
        printedBanner = true;
        console.log('\n============================================================');
        console.log(`RUKUNIN HTTPS URL: ${match[0]}`);
        console.log('============================================================\n');
      } else if (token && !loggedConnected && /Registered tunnel connection/i.test(text)) {
        loggedConnected = true;
        console.log('[tunnel] Cloudflare Named Tunnel terhubung & online!');
      } else if (/status 429|too many requests/i.test(text)) {
        sawRateLimit = true;
        process.stderr.write(`[tunnel] ${text}`);
      } else if (/error|failed|ERR /i.test(text)) {
        process.stderr.write(`[tunnel] ${text}`);
      }
    };

    tunnelChild.stdout?.on('data', handleChunk);
    tunnelChild.stderr?.on('data', handleChunk);
    tunnelChild.on('exit', (code) => {
      tunnelChild = null;
      if (isShuttingDown) return;
      if (code && code !== 0) {
        const connectedBefore = printedBanner || loggedConnected;
        const nextAttempt = connectedBefore ? 1 : attempt + 1;
        const delaySec = connectedBefore
          ? 10
          : sawRateLimit
            ? Math.min(120, 30 * attempt)
            : Math.min(60, 15 * attempt);
        console.warn(
          sawRateLimit
            ? `[tunnel] Cloudflare Quick Tunnel kena limit sementara (429). Mencoba ulang otomatis dalam ${delaySec} detik (server tetap aktif)...`
            : `[tunnel] cloudflared berhenti (kode ${code}). Mencoba ulang otomatis dalam ${delaySec} detik...`,
        );
        tunnelRetryTimer = setTimeout(() => {
          tunnelRetryTimer = null;
          void startCloudflaredTunnel(nextAttempt);
        }, delaySec * 1000);
      }
    });
  } catch (err) {
    console.warn('[tunnel] Gagal memulai Cloudflare Tunnel (server tetap berjalan di HTTP):', err.message);
  }
}

const serverChild = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_ENV: process.env.NODE_ENV || 'production',
  },
});

setTimeout(() => {
  void startCloudflaredTunnel(1);
}, 2000);

function shutdown(signal) {
  isShuttingDown = true;
  if (tunnelRetryTimer) {
    clearTimeout(tunnelRetryTimer);
    tunnelRetryTimer = null;
  }
  if (tunnelChild && !tunnelChild.killed) {
    tunnelChild.kill(signal);
  }
  if (!serverChild.killed) {
    serverChild.kill(signal);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

serverChild.on('exit', (code, signal) => {
  isShuttingDown = true;
  if (tunnelRetryTimer) {
    clearTimeout(tunnelRetryTimer);
    tunnelRetryTimer = null;
  }
  if (tunnelChild && !tunnelChild.killed) {
    tunnelChild.kill('SIGTERM');
  }
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
