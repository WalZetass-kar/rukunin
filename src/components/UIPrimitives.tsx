import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  RotateCcw,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';
import { formatRupiah } from '../lib/format.ts';

const STATUS_META: Record<
  string,
  { label: string; colorClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  paid: { label: 'Lunas', colorClass: 'text-[#2E765D]', icon: CheckCircle2 },
  verified: { label: 'Terverifikasi', colorClass: 'text-[#2E765D]', icon: CheckCircle2 },
  posted: { label: 'Terposting', colorClass: 'text-[#2E765D]', icon: CheckCircle2 },
  approved: { label: 'Disetujui', colorClass: 'text-[#2E765D]', icon: CheckCircle2 },
  active: { label: 'Aktif', colorClass: 'text-[#2E765D]', icon: CheckCircle2 },
  occupied: { label: 'Dihuni', colorClass: 'text-[#2E765D]', icon: CheckCircle2 },
  partially_paid: { label: 'Dibayar Sebagian', colorClass: 'text-[#D97706]', icon: Clock },
  pending: { label: 'Menunggu Verifikasi', colorClass: 'text-[#D97706]', icon: Clock },
  pending_approval: { label: 'Menunggu Persetujuan', colorClass: 'text-[#D97706]', icon: Clock },
  unpaid: { label: 'Belum Dibayar', colorClass: 'text-[#64748B]', icon: Clock },
  draft: { label: 'Draf', colorClass: 'text-[#64748B]', icon: Clock },
  vacant: { label: 'Kosong', colorClass: 'text-[#64748B]', icon: Clock },
  overdue: { label: 'Terlambat', colorClass: 'text-[#DC2626]', icon: AlertTriangle },
  rejected: { label: 'Ditolak', colorClass: 'text-[#DC2626]', icon: XCircle },
  cancelled: { label: 'Dibatalkan', colorClass: 'text-[#64748B]', icon: XCircle },
  reversed: { label: 'Dikoreksi (Reversal)', colorClass: 'text-[#DC2626]', icon: RotateCcw },
  voided: { label: 'Dibatalkan (Void)', colorClass: 'text-[#DC2626]', icon: RotateCcw },
  inactive: { label: 'Nonaktif', colorClass: 'text-[#64748B]', icon: XCircle },
};

export const StatusLabel: React.FC<{ status: string }> = ({ status }) => {
  const meta = STATUS_META[status] ?? {
    label: status,
    colorClass: 'text-[#64748B]',
    icon: Clock,
  };
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
};

export const MoneyDisplay: React.FC<{
  amount: string | number;
  className?: string;
  direction?: 1 | -1;
}> = ({ amount, className = '', direction }) => {
  const formatted = formatRupiah(amount);
  const prefix = direction === 1 ? '+' : direction === -1 ? '-' : '';
  return <span className={`font-mono-tabular tabular-nums ${className}`}>{prefix}{formatted}</span>;
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="border border-dashed border-[#CBD5E1] bg-white rounded-xl py-12 px-6 text-center">
    <h3 className="text-base font-semibold text-[#1F2937]">{title}</h3>
    <p className="mt-1.5 text-sm text-[#64748B] max-w-md mx-auto leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-5 inline-flex items-center justify-center rounded-lg bg-[#173C35] px-4 py-2 text-sm font-medium text-white hover:bg-[#1f4f46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E765D]/40 transition-colors whitespace-nowrap"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
  zIndexClass?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-2xl', zIndexClass = 'z-50' }) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center bg-[#0F2924]/45 backdrop-blur-[2px] p-0 sm:p-4`}
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`w-full ${maxWidth} bg-white rounded-t-2xl sm:rounded-xl border border-[#E2E8F0] shadow-xl max-h-[90vh] flex flex-col`}>
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-base font-semibold text-[#173C35]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#64748B]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#1F2937] hover:bg-[#F5F7F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E765D]/40 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  requireReason?: boolean;
  reasonLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: (reason?: string) => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel,
  requireReason = false,
  reasonLabel = 'Alasan tindakan (wajib dicatat di audit log)',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!open) {
      setReason('');
    }
  }, [open]);

  if (!open) return null;

  const canSubmit = !requireReason || reason.trim().length >= 3;

  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md" zIndexClass="z-[70]">
      <p className="text-sm text-[#475569] leading-relaxed">{description}</p>
      {requireReason && (
        <div className="mt-4">
          <label className="block text-xs font-medium text-[#1F2937] mb-1.5">{reasonLabel}</label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Tuliskan alasan yang jelas dan dapat dipertanggungjawabkan..."
            className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#1F2937] focus:border-[#2E765D] focus:outline-none"
          />
        </div>
      )}
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="px-4 py-2 text-sm font-medium text-[#475569] border border-[#E2E8F0] rounded-lg hover:bg-[#F5F7F4] transition-colors whitespace-nowrap"
        >
          Batal
        </button>
        <button
          type="button"
          disabled={!canSubmit || loading}
          onClick={() => onConfirm(requireReason ? reason.trim() : undefined)}
          className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors whitespace-nowrap disabled:opacity-50 ${
            danger ? 'bg-[#DC2626] hover:bg-[#b91c1c]' : 'bg-[#173C35] hover:bg-[#1f4f46]'
          }`}
        >
          {loading ? 'Memproses...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
};

export const PWAInstallButton: React.FC<{ variant?: 'light' | 'dark' }> = ({ variant = 'light' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
          variant === 'dark'
            ? 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
            : 'border border-[#E2E8F0] bg-white text-[#173C35] hover:bg-[#F5F7F4]'
        }`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Pasang Aplikasi</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            variant === 'dark'
              ? 'bg-white/10 text-white hover:bg-white/20 border border-white/15'
              : 'border border-[#E2E8F0] bg-white text-[#173C35] hover:bg-[#F5F7F4]'
          }`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Pasang di iOS</span>
        </button>

        <Modal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Pasang Rukunin di iPhone / iPad"
          maxWidth="max-w-sm"
        >
          <ol className="space-y-2.5 text-sm text-[#475569] list-decimal list-inside">
            <li>Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah Safari.</li>
            <li>Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</li>
            <li>Ketuk <strong>Tambah</strong> untuk membuka Rukunin seperti aplikasi native.</li>
          </ol>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            className="mt-5 w-full rounded-lg bg-[#173C35] py-2.5 text-sm font-medium text-white hover:bg-[#1f4f46]"
          >
            Mengerti
          </button>
        </Modal>
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#D97706] px-3.5 py-2 text-xs font-medium text-white shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Mode Offline — Data finansial hanya dapat diubah saat terhubung ke server.</span>
    </div>
  );
};
