export function formatRupiah(value: string | number | null | undefined): string {
  const num = typeof value === 'string' ? Number(value) : Number(value ?? 0);
  if (!Number.isFinite(num)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(num));
}

export function formatDateId(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '-';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeId(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '-';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return (
    d.toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  );
}

export const ROLE_LABELS: Record<string, string> = {
  rt_chair: 'Ketua RT',
  treasurer: 'Bendahara',
  staff: 'Petugas',
  resident: 'Warga',
};

export const CHANNEL_LABELS: Record<string, string> = {
  cash: 'Tunai',
  bank_transfer: 'Transfer Bank',
  qris_manual: 'QRIS / Referensi',
  other: 'Lainnya',
};

export const OCCUPANCY_LABELS: Record<string, string> = {
  occupied: 'Dihuni',
  vacant: 'Kosong',
  inactive: 'Nonaktif',
};

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  waste: 'Kebersihan & Sampah',
  security: 'Keamanan & Ronda',
  social: 'Sosial & Lingkungan',
  general: 'Kas Umum',
};
