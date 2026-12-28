export type SiagaSubTab = 'overview' | 'ptt' | 'sos' | 'ronda' | 'chat' | 'map' | 'governance';

export type SafetyStatusValue = 'safe' | 'need_help' | 'injured' | 'unknown' | 'offline';

export type EmergencyTypeValue =
  | 'fire'
  | 'accident'
  | 'crime_security'
  | 'medical'
  | 'disaster'
  | 'other';

export interface SiagaChannel {
  id: string;
  groupId: string;
  name: string;
  channelCode: string;
  channelType: string;
  pttAdminOnly?: boolean;
  priorityLevel: number;
}

export interface SiagaGroupMembership {
  id: string;
  groupId: string;
  userId: string;
  groupRole: string;
  canPtt: boolean;
  canSendSos: boolean;
  canShareLocation: boolean;
  canActAsBridge: boolean;
  canOverridePtt: boolean;
  isMutedByAdmin: boolean;
}

export interface SiagaGroup {
  id: string;
  name: string;
  slug: string;
  groupType: string;
  description: string | null;
  isDefault: boolean;
  pttMaxDurationSec: number;
  sosEscalationSec: number;
  bridgeEnabled: boolean;
  myMembership: SiagaGroupMembership | null;
  channels: SiagaChannel[];
}

export interface SiagaMemberSafety {
  userId: string;
  fullName: string;
  safetyStatus: SafetyStatusValue;
  statusNote: string | null;
  clientUpdatedAt: string;
  expiresAt: string;
  isStale: boolean;
}

export interface SiagaOnlineUser {
  userId: string;
  fullName: string;
  deviceId: string | null;
  connectedAt: string;
}

export interface SiagaActiveFloor {
  channelId: string;
  groupId: string;
  pttSessionId: string;
  speakerUserId: string;
  speakerName: string;
  priority: string;
  startedAt: string;
  expiresAt: string;
  maxDurationSec: number;
}

export interface SiagaSosResponseItem {
  id: string;
  sosAlertId: string;
  responderUserId: string;
  responderName: string;
  responseType: string;
  etaMinutes: number | null;
  note: string | null;
  respondedAt: string;
}

export interface SiagaSosAlert {
  id: string;
  groupId: string;
  groupName?: string;
  senderUserId: string;
  senderName: string;
  emergencyType: EmergencyTypeValue;
  severity: string;
  title: string | null;
  description: string | null;
  latitude: string | null;
  longitude: string | null;
  accuracyMeters?: number | null;
  locationFreshness: string;
  status: string;
  escalationLevel: number;
  originMode: string;
  hopCount?: number;
  triggeredAt: string;
  acknowledgedAt: string | null;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
  responses?: SiagaSosResponseItem[];
}

export interface SiagaDevice {
  id: string;
  userId: string;
  ownerName?: string;
  deviceUuid: string;
  deviceName: string;
  platform: string;
  osVersion?: string | null;
  supportsWifiDirect: boolean;
  supportsBle: boolean;
  trustStatus: string;
  lastSeenAt: string;
}

export interface SiagaBootstrapData {
  me: {
    userId: string;
    fullName: string;
    role: string;
    tenantId: string;
    tenantName: string;
    safetyStatus: {
      safetyStatus: SafetyStatusValue;
      statusNote: string | null;
      clientUpdatedAt: string;
      expiresAt: string;
      isStale: boolean;
    } | null;
  };
  groups: SiagaGroup[];
  activeSos: SiagaSosAlert[];
  memberStatuses: SiagaMemberSafety[];
  myDevices: SiagaDevice[];
  activeBridgeCount: number;
  onlineUsers: SiagaOnlineUser[];
  activeFloors: SiagaActiveFloor[];
  sosWindow?: {
    isOpen: boolean;
    startTime: string;
    endTime: string;
    timezone: string;
    currentTimeWib: string;
  };
}

export function getClientSosWindowStatus(now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = (Number(parts.find((p) => p.type === 'hour')?.value ?? '0') || 0) % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0') || 0;
  const totalMinutes = hour * 60 + minute;
  return {
    isOpen: totalMinutes >= 8 * 60 && totalMinutes < 17 * 60,
    startTime: '08:00',
    endTime: '17:00',
    currentTimeWib: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

export interface SiagaMessage {
  id: string;
  groupId: string;
  senderUserId: string;
  senderName: string;
  clientMessageId: string;
  messageType: string;
  ciphertextPayload: string;
  metadataJson: Record<string, unknown> | null;
  originMode: string;
  hopCount: number;
  originCreatedAt: string;
  serverReceivedAt: string;
  receiptSummary?: { delivered: number; read: number };
  pendingOffline?: boolean;
}

export interface SiagaGroupMemberDetail {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  tenantRole: string;
  groupRole: string;
  canPtt: boolean;
  canSendSos: boolean;
  canShareLocation: boolean;
  canActAsBridge: boolean;
  canOverridePtt: boolean;
  isMutedByAdmin: boolean;
  status: string;
  joinedAt: string;
}

export interface SiagaLocationPin {
  shareId: string;
  userId: string;
  fullName: string;
  shareMode: string;
  precisionLevel: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  freshnessState: 'realtime' | 'last_known' | 'expired';
  recordedAt: string;
  expiresAt: string;
}

export interface SiagaBridgeNode {
  id: string;
  deviceId: string;
  deviceName: string;
  platform: string;
  userId: string;
  ownerName: string;
  isBridgeEnabled: boolean;
  bridgeMode: string;
  batterySaverPolicy: string;
  maxHopLimit: number;
  maxQueueMb: number;
  currentHealthStatus: string;
  forwardedCount: number;
  lastHeartbeatAt: string | null;
}

export interface SiagaAuditLog {
  id: string;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadataJson: Record<string, unknown> | null;
  createdAt: string;
}

export interface SiagaWsEnvelope {
  event: string;
  event_id: string;
  tenant_id: string;
  sent_at: string;
  data: Record<string, unknown>;
}

export const SAFETY_STATUS_META: Record<
  SafetyStatusValue,
  { label: string; color: string; bg: string; border: string; description: string }
> = {
  safe: {
    label: 'Aman',
    color: 'text-[#2E765D]',
    bg: 'bg-[#ECFDF5]',
    border: 'border-[#A7F3D0]',
    description: 'Kondisi aman dan terkendali',
  },
  need_help: {
    label: 'Butuh Bantuan',
    color: 'text-[#B45309]',
    bg: 'bg-[#FFFBEB]',
    border: 'border-[#FDE68A]',
    description: 'Memerlukan pertolongan atau pengecekan segera',
  },
  injured: {
    label: 'Terluka',
    color: 'text-[#DC2626]',
    bg: 'bg-[#FEF2F2]',
    border: 'border-[#FECACA]',
    description: 'Membutuhkan bantuan medis darurat',
  },
  unknown: {
    label: 'Belum Melapor',
    color: 'text-[#475569]',
    bg: 'bg-[#F8FAFC]',
    border: 'border-[#E2E8F0]',
    description: 'Belum ada laporan keselamatan terbaru',
  },
  offline: {
    label: 'Offline',
    color: 'text-[#64748B]',
    bg: 'bg-[#F1F5F9]',
    border: 'border-[#CBD5E1]',
    description: 'Perangkat tidak terhubung ke jaringan',
  },
};

export const EMERGENCY_TYPE_META: Record<
  EmergencyTypeValue,
  { label: string; shortLabel: string; hint: string }
> = {
  fire: { label: 'Kebakaran', shortLabel: 'Kebakaran', hint: 'Api, asap tebal, korsleting listrik' },
  crime_security: {
    label: 'Keamanan / Pencurian',
    shortLabel: 'Keamanan',
    hint: 'Orang mencurigakan, pembobolan, keributan',
  },
  medical: {
    label: 'Darurat Medis',
    shortLabel: 'Medis',
    hint: 'Serangan jantung, pingsan, butuh ambulans',
  },
  accident: {
    label: 'Kecelakaan',
    shortLabel: 'Kecelakaan',
    hint: 'Kecelakaan lalu lintas atau jatuh di lingkungan',
  },
  disaster: {
    label: 'Bencana Alam',
    shortLabel: 'Bencana',
    hint: 'Banjir, pohon tumbang, gempa bumi',
  },
  other: {
    label: 'Darurat Lainnya',
    shortLabel: 'Lainnya',
    hint: 'Keadaan mendesak lain di lingkungan',
  },
};

export const SOS_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  triggered: { label: 'Aktif — Menunggu Respon', color: 'text-[#DC2626]' },
  acknowledged: { label: 'Diterima Pengurus', color: 'text-[#D97706]' },
  responding: { label: 'Tim Menuju Lokasi', color: 'text-[#1D4ED8]' },
  resolved: { label: 'Selesai Ditangani', color: 'text-[#2E765D]' },
  false_alarm: { label: 'Alarm Palsu', color: 'text-[#64748B]' },
  cancelled: { label: 'Dibatalkan Pelapor', color: 'text-[#64748B]' },
};

export const GROUP_ROLE_LABELS: Record<string, string> = {
  group_admin: 'Admin Grup',
  coordinator: 'Koordinator Ronda',
  member: 'Anggota Warga',
  listener_only: 'Pendengar Saja',
};

export const GROUP_TYPE_LABELS: Record<string, string> = {
  neighborhood_rt: 'Lingkungan RT/RW',
  ronda_security: 'Tim Ronda & Keamanan',
  emergency_response: 'Tanggap Darurat',
  custom: 'Grup Khusus',
};

export const BRIDGE_MODE_LABELS: Record<string, string> = {
  online_gateway: 'Gateway Internet (Online)',
  offline_store_forward: 'Store & Forward Offline',
  dual: 'Dual Mode (Hybrid)',
};

export const BATTERY_POLICY_LABELS: Record<string, string> = {
  always_on_charging: 'Hanya saat mengisi daya',
  above_30_pct: 'Aktif jika baterai > 30%',
  above_50_pct: 'Aktif jika baterai > 50%',
  manual_only: 'Manual oleh pemilik perangkat',
};

export function formatRelativeTimeId(iso: string | null | undefined): string {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  const diffSec = Math.floor((Date.now() - dt.getTime()) / 1000);
  if (diffSec < 10) return 'baru saja';
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(dt);
}

export function buildSafeOsmUrl(lat: number, lng: number): string | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const safeLat = encodeURIComponent(lat.toFixed(6));
  const safeLng = encodeURIComponent(lng.toFixed(6));
  return `https://www.openstreetmap.org/?mlat=${safeLat}&mlon=${safeLng}#map=17/${safeLat}/${safeLng}`;
}
