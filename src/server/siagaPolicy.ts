export interface SosWindowStatus {
  isOpen: boolean;
  startTime: string;
  endTime: string;
  timezone: string;
  currentTimeWib: string;
}

const BROADCAST_ADMIN_ROLES = new Set(['rt_chair', 'staff', 'treasurer']);
const BROADCAST_GROUP_ROLES = new Set(['group_admin', 'coordinator']);

export function isSiagaBroadcastSpeakerRole(
  appRole: string,
  member?: { groupRole?: string | null } | null,
): boolean {
  if (BROADCAST_ADMIN_ROLES.has(appRole)) {
    return true;
  }
  const groupRole = member?.groupRole ?? '';
  return BROADCAST_GROUP_ROLES.has(groupRole);
}

export function getSosWindowStatus(now: Date = new Date()): SosWindowStatus {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minuteRaw = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const hour = Number.isFinite(hourRaw) ? hourRaw % 24 : 0;
  const minute = Number.isFinite(minuteRaw) ? minuteRaw : 0;

  // Aktif pukul 08:00 s/d 17:00 WIB (tepat 17:00 ditutup pada 17:01, atau 08 <= jam < 17)
  const minutesOfDay = hour * 60 + minute;
  const isOpen = minutesOfDay >= 8 * 60 && minutesOfDay < 17 * 60;
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');

  return {
    isOpen,
    startTime: '08:00',
    endTime: '17:00',
    timezone: 'Asia/Jakarta',
    currentTimeWib: `${hh}:${mm}`,
  };
}
