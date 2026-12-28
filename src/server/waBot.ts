import fs from 'fs';
import path from 'path';
import pino from 'pino';
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WASocket,
} from '@whiskeysockets/baileys';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { platformSettings, tenants } from '../db/schema.ts';

export type WaConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'qr_ready'
  | 'pairing_ready'
  | 'connected';

export interface WaBotStateSnapshot {
  status: WaConnectionStatus;
  qrCode: string | null;
  pairingCode: string | null;
  botPhoneNumber: string | null;
  adminNotifyPhone: string | null;
  lastConnectedAt: string | null;
  lastError: string | null;
}

const AUTH_DIR = path.resolve(process.cwd(), 'data', 'wa-auth');
const logger = pino({ level: 'silent' });

let activeSocket: WASocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

const state: WaBotStateSnapshot = {
  status: 'disconnected',
  qrCode: null,
  pairingCode: null,
  botPhoneNumber: null,
  adminNotifyPhone: null,
  lastConnectedAt: null,
  lastError: null,
};

export function normalizeIndoPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

async function loadSettingsIntoState() {
  try {
    const [row] = await db
      .select()
      .from(platformSettings)
      .where(eq(platformSettings.id, 'default'))
      .limit(1);
    if (row) {
      state.adminNotifyPhone = row.adminNotifyPhone ?? state.adminNotifyPhone;
      state.botPhoneNumber = row.botPhoneNumber ?? state.botPhoneNumber;
    }
  } catch {
    // Ignore early startup errors before tables are ready
  }
}

export async function getWaBotStatus(): Promise<WaBotStateSnapshot> {
  await loadSettingsIntoState();
  return { ...state };
}

export async function savePlatformWaSettings(params: {
  adminNotifyPhone?: string | null;
  botPhoneNumber?: string | null;
}): Promise<WaBotStateSnapshot> {
  const cleanAdmin =
    params.adminNotifyPhone !== undefined
      ? params.adminNotifyPhone
        ? normalizeIndoPhone(params.adminNotifyPhone)
        : null
      : undefined;
  const cleanBot =
    params.botPhoneNumber !== undefined
      ? params.botPhoneNumber
        ? normalizeIndoPhone(params.botPhoneNumber)
        : null
      : undefined;

  const [existing] = await db
    .select()
    .from(platformSettings)
    .where(eq(platformSettings.id, 'default'))
    .limit(1);

  if (!existing) {
    await db.insert(platformSettings).values({
      id: 'default',
      adminNotifyPhone: cleanAdmin ?? null,
      botPhoneNumber: cleanBot ?? null,
    });
  } else {
    await db
      .update(platformSettings)
      .set({
        ...(cleanAdmin !== undefined ? { adminNotifyPhone: cleanAdmin } : {}),
        ...(cleanBot !== undefined ? { botPhoneNumber: cleanBot } : {}),
        updatedAt: new Date(),
      })
      .where(eq(platformSettings.id, 'default'));
  }

  if (cleanAdmin !== undefined) state.adminNotifyPhone = cleanAdmin;
  if (cleanBot !== undefined) state.botPhoneNumber = cleanBot;
  return getWaBotStatus();
}

function clearAuthFolder() {
  try {
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

async function handleIncomingWaCommand(
  replyJid: string,
  senderCandidates: string[],
  isFromMe: boolean,
  text: string,
) {
  const trimmed = text.trim();
  const match = trimmed.match(/^(SETUJUI|TOLAK)\s+(RT-[A-Z0-9]+)$/i);
  if (!match) return;

  await loadSettingsIntoState();
  const adminDigits = state.adminNotifyPhone ? normalizeIndoPhone(state.adminNotifyPhone) : '';
  const botDigits = activeSocket?.user?.id ? activeSocket.user.id.replace(/[:@].*/g, '') : '';
  const botLidDigits = (activeSocket?.user as { lid?: string } | undefined)?.lid
    ? (activeSocket?.user as { lid?: string }).lid!.replace(/[:@].*/g, '')
    : '';

  const candidateDigits = senderCandidates
    .map((j) => j.replace(/[:@].*/g, ''))
    .filter(Boolean);

  const isAuthorizedSelfChat =
    isFromMe &&
    (candidateDigits.includes(adminDigits) ||
      (botDigits && candidateDigits.includes(botDigits)) ||
      (botLidDigits && candidateDigits.includes(botLidDigits)));

  const isAuthorizedAdmin = Boolean(adminDigits && candidateDigits.includes(adminDigits));

  if (!isAuthorizedAdmin && !isAuthorizedSelfChat) {
    console.log('[WA Bot] Ignored unauthorized command from', candidateDigits, 'expected admin:', adminDigits);
    return;
  }

  const action = match[1].toUpperCase();
  const tenantCode = match[2].toUpperCase();

  const [tenant] = await db
    .select()
    .from(tenants)
    .where(eq(tenants.tenantCode, tenantCode))
    .limit(1);

  const sendReply = async (msgText: string) => {
    if (!activeSocket || state.status !== 'connected') return;
    await activeSocket.sendMessage(replyJid, { text: msgText });
  };

  if (!tenant) {
    await sendReply(`Kode RT *${tenantCode}* tidak ditemukan.`);
    return;
  }

  if (tenant.status !== 'pending_review') {
    await sendReply(`RT *${tenant.name}* (${tenantCode}) sudah berstatus *${tenant.status}*.`);
    return;
  }

  const nextStatus = action === 'SETUJUI' ? 'active' : 'rejected';
  await db
    .update(tenants)
    .set({
      status: nextStatus,
      reviewedAt: new Date(),
      reviewTokenHash: null,
      reviewTokenExpiresAt: null,
      reviewNote: `Diproses via WhatsApp (${action})`,
    })
    .where(eq(tenants.id, tenant.id));

  await sendReply(
    nextStatus === 'active'
      ? `✅ *${tenant.name}* (${tenantCode}) telah *DISETUJUI* dan kini aktif.`
      : `❌ *${tenant.name}* (${tenantCode}) telah *DITOLAK*.`,
  );
}

export async function connectWaBot(
  mode: 'qr' | 'pairing',
  botPhoneInput?: string,
): Promise<WaBotStateSnapshot> {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  if (activeSocket) {
    try {
      activeSocket.end(undefined);
    } catch {
      // ignore
    }
    activeSocket = null;
  }

  await loadSettingsIntoState();

  const normalizedBotPhone = botPhoneInput ? normalizeIndoPhone(botPhoneInput) : state.botPhoneNumber ?? '';
  if (mode === 'pairing' && (!normalizedBotPhone || normalizedBotPhone.length < 10)) {
    state.status = 'disconnected';
    state.lastError = 'Masukkan nomor HP WhatsApp bot yang valid (contoh: 0812xxxx atau 62812xxxx).';
    return { ...state };
  }

  if (botPhoneInput) {
    await savePlatformWaSettings({ botPhoneNumber: normalizedBotPhone });
  }

  if (mode === 'pairing') {
    clearAuthFolder();
  }

  fs.mkdirSync(AUTH_DIR, { recursive: true });
  state.status = 'connecting';
  state.qrCode = null;
  state.pairingCode = null;
  state.lastError = null;

  const { state: authState, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger,
    auth: authState,
    browser: Browsers.ubuntu('RuangRT Bot'),
    printQRInTerminal: false,
  });

  activeSocket = sock;

  sock.ev.on('creds.update', saveCreds);

  if (mode === 'pairing' && !authState.creds.registered) {
    setTimeout(async () => {
      try {
        if (activeSocket !== sock) return;
        const code = await sock.requestPairingCode(normalizedBotPhone);
        state.pairingCode = code;
        state.status = 'pairing_ready';
      } catch (err) {
        state.lastError = err instanceof Error ? err.message : 'Gagal membuat kode pairing.';
        state.status = 'disconnected';
      }
    }, 1500);
  }

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr && mode === 'qr') {
      state.qrCode = qr;
      state.pairingCode = null;
      state.status = 'qr_ready';
    }

    if (connection === 'open') {
      state.status = 'connected';
      state.qrCode = null;
      state.pairingCode = null;
      state.lastError = null;
      state.lastConnectedAt = new Date().toISOString();
    } else if (connection === 'close') {
      const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output
        ?.statusCode;
      const loggedOut = statusCode === DisconnectReason.loggedOut;

      if (loggedOut) {
        clearAuthFolder();
        activeSocket = null;
        state.status = 'disconnected';
        state.qrCode = null;
        state.pairingCode = null;
        state.lastError = 'Sesi WhatsApp bot keluar. Silakan hubungkan ulang.';
      } else if (activeSocket === sock) {
        if (authState.creds.registered) {
          state.status = 'connecting';
          reconnectTimer = setTimeout(() => {
            void connectWaBot('qr');
          }, 3000);
        } else if (mode === 'pairing' && !state.pairingCode) {
          state.status = 'connecting';
          reconnectTimer = setTimeout(() => {
            void connectWaBot('pairing', normalizedBotPhone);
          }, 2500);
        } else if (!state.qrCode && !state.pairingCode) {
          state.status = 'disconnected';
          state.lastError = 'Koneksi WhatsApp terputus sebelum ditautkan. Silakan coba hubungkan ulang.';
        }
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const msg of messages) {
      const remoteJid = msg.key.remoteJid;
      const remoteJidAlt = (msg.key as { remoteJidAlt?: string }).remoteJidAlt;
      const replyJid = remoteJidAlt || remoteJid;
      if (!replyJid || replyJid.endsWith('@g.us')) continue;

      const innerMsg = msg.message?.ephemeralMessage?.message ?? msg.message;
      const text =
        innerMsg?.conversation ||
        innerMsg?.extendedTextMessage?.text ||
        '';
      if (!text) continue;

      const candidates = [remoteJid, remoteJidAlt, msg.key.participant].filter(
        (v): v is string => Boolean(v),
      );
      await handleIncomingWaCommand(replyJid, candidates, Boolean(msg.key.fromMe), text).catch(
        (err) => console.error('[WA Bot] Command error:', err),
      );
    }
  });

  return { ...state };
}

export async function disconnectWaBot(): Promise<WaBotStateSnapshot> {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (activeSocket) {
    try {
      await activeSocket.logout();
    } catch {
      try {
        activeSocket.end(undefined);
      } catch {
        // ignore
      }
    }
    activeSocket = null;
  }
  clearAuthFolder();
  state.status = 'disconnected';
  state.qrCode = null;
  state.pairingCode = null;
  state.lastError = null;
  return { ...state };
}

export async function sendWaMessage(phone: string, text: string): Promise<boolean> {
  if (!activeSocket || state.status !== 'connected') {
    return false;
  }
  const normalized = normalizeIndoPhone(phone);
  if (!normalized) return false;
  await activeSocket.sendMessage(`${normalized}@s.whatsapp.net`, { text });
  return true;
}

export async function notifyAdminNewTenant(params: {
  tenantName: string;
  tenantCode: string;
  address?: string | null;
  district?: string | null;
  city?: string | null;
  creatorName: string;
  creatorEmail: string;
  creatorPhone?: string | null;
  reviewToken: string;
  publicBaseUrl: string;
}): Promise<boolean> {
  await loadSettingsIntoState();
  const target = state.adminNotifyPhone;
  if (!target || !activeSocket || state.status !== 'connected') {
    return false;
  }

  const base = params.publicBaseUrl.replace(/\/$/, '');
  const approveUrl = `${base}/api/v1/platform/tenants/review?token=${encodeURIComponent(params.reviewToken)}&action=approve`;
  const rejectUrl = `${base}/api/v1/platform/tenants/review?token=${encodeURIComponent(params.reviewToken)}&action=reject`;
  const location = [params.address, params.district, params.city].filter(Boolean).join(', ') || '-';

  const message = [
    '🏘️ *PENGAJUAN RT BARU RUKUNIN*',
    '',
    `• *Nama RT:* ${params.tenantName}`,
    `• *Kode:* ${params.tenantCode}`,
    `• *Wilayah:* ${location}`,
    `• *Pendaftar:* ${params.creatorName} (${params.creatorEmail})`,
    `• *No. HP:* ${params.creatorPhone || '-'}`,
    '',
    `✅ *Setujui (1-Klik):* ${approveUrl}`,
    `❌ *Tolak (1-Klik):* ${rejectUrl}`,
    '',
    `Atau balas chat ini: *SETUJUI ${params.tenantCode}* / *TOLAK ${params.tenantCode}*`,
  ].join('\n');

  return sendWaMessage(target, message);
}

export function initWaBotIfSessionExists() {
  if (fs.existsSync(AUTH_DIR)) {
    void loadSettingsIntoState().then(() => connectWaBot('qr')).catch(() => {});
  } else {
    void loadSettingsIntoState();
  }
}
