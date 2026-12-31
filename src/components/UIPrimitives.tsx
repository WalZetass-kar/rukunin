import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Inbox,
  RotateCcw,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';
import { formatRupiah } from '../lib/format.ts';

type StatusTone = 'emerald' | 'amber' | 'red' | 'slate' | 'blue';

const STATUS_TONE_CLASS: Record<StatusTone, string> = {
  emerald: 'bg-[#D6F7E8] text-[#0E3B2E] border-[#9CD8BC]',
  amber: 'bg-[#FDF6E8] text-[#A87128] border-[#F0D9AD]',
  red: 'bg-[#FCEFEF] text-[#B85454] border-[#F2CCCC]',
  blue: 'bg-[#E6F1FC] text-[#1D4ED8] border-[#BFDBFE]',
  slate: 'bg-[#EFF4F1] text-[#52655E] border-[#D6E2DC]',
};

const SEMANTIC_TONE_MAP: Record<string, StatusTone> = {
  success: 'emerald',
  warning: 'amber',
  danger: 'red',
  info: 'blue',
  neutral: 'slate',
};

const STATUS_META: Record<
  string,
  { label: string; tone: StatusTone; icon: React.ComponentType<{ className?: string }> }
> = {
  paid: { label: 'Lunas', tone: 'emerald', icon: CheckCircle2 },
  verified: { label: 'Terverifikasi', tone: 'emerald', icon: CheckCircle2 },
  posted: { label: 'Terposting', tone: 'emerald', icon: CheckCircle2 },
  approved: { label: 'Disetujui', tone: 'emerald', icon: CheckCircle2 },
  active: { label: 'Aktif', tone: 'emerald', icon: CheckCircle2 },
  occupied: { label: 'Dihuni', tone: 'emerald', icon: CheckCircle2 },
  partially_paid: { label: 'Dibayar Sebagian', tone: 'amber', icon: Clock },
  pending: { label: 'Menunggu Verifikasi', tone: 'amber', icon: Clock },
  pending_approval: { label: 'Menunggu Persetujuan', tone: 'amber', icon: Clock },
  unpaid: { label: 'Belum Dibayar', tone: 'slate', icon: Clock },
  draft: { label: 'Draf', tone: 'slate', icon: Clock },
  vacant: { label: 'Kosong', tone: 'slate', icon: Clock },
  overdue: { label: 'Terlambat', tone: 'red', icon: AlertTriangle },
  rejected: { label: 'Ditolak', tone: 'red', icon: XCircle },
  cancelled: { label: 'Dibatalkan', tone: 'slate', icon: XCircle },
  reversed: { label: 'Dikoreksi (Reversal)', tone: 'red', icon: RotateCcw },
  voided: { label: 'Dibatalkan (Void)', tone: 'red', icon: RotateCcw },
  inactive: { label: 'Nonaktif', tone: 'slate', icon: XCircle },
};

export const StatusLabel: React.FC<{
  status?: string;
  tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  children?: React.ReactNode;
}> = ({ status, tone, children }) => {
  if (tone && children !== undefined) {
    const mappedTone = SEMANTIC_TONE_MAP[tone] ?? 'slate';
    const Icon =
      tone === 'success'
        ? CheckCircle2
        : tone === 'danger'
          ? XCircle
          : Clock;
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap ${STATUS_TONE_CLASS[mappedTone]}`}
      >
        <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{children}</span>
      </span>
    );
  }
  const key = status ?? '';
  const meta = STATUS_META[key] ?? {
    label: key,
    tone: 'slate' as StatusTone,
    icon: Clock,
  };
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap ${STATUS_TONE_CLASS[meta.tone]}`}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
};

export type IconBadgeTone = 'forest' | 'emerald' | 'amber' | 'red' | 'slate' | 'glass';

const ICON_BADGE_CLASS: Record<IconBadgeTone, string> = {
  forest: 'bg-[#3A6C5F] text-white border-[#4E8576]/40',
  emerald: 'bg-[#E9F5EF] text-[#2F6A56] border-[#CBE3D6]',
  amber: 'bg-[#FDF5E6] text-[#B47A2C] border-[#F1DAB0]',
  red: 'bg-[#FCEFEF] text-[#C45D5D] border-[#F2CECE]',
  slate: 'bg-[#EFF4F1] text-[#52655E] border-[#D8E3DD]',
  glass: 'bg-white/18 text-[#E3F7EE] border-white/25',
};

export const IconBadge: React.FC<{
  tone?: IconBadgeTone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  children: React.ReactNode;
}> = ({ tone = 'emerald', size = 'md', className = '', children }) => {
  const sizeClass =
    size === 'sm' ? 'w-8 h-8 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-xl' : 'w-9 h-9 rounded-xl';
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center border shrink-0 ${sizeClass} ${ICON_BADGE_CLASS[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

/** Compact inline SVG sparkline/area trend for Statistics & Financial KPI cards. */
export const MiniSparkline: React.FC<{
  values: number[];
  color?: string;
  height?: number;
  className?: string;
}> = ({ values, color = '#2E765D', height = 28, className = '' }) => {
  const pts = values.length >= 2 ? values : [0, ...values, 0];
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const w = 112;
  const padY = 4;
  const innerH = height - padY * 2;
  const coords = pts.map((v, i) => {
    const x = (i / Math.max(1, pts.length - 1)) * w;
    const y = padY + innerH - ((v - min) / span) * innerH;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))] as const;
  });
  const linePath = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  const areaPath = `${linePath} L${w} ${height} L0 ${height} Z`;
  const [lastX, lastY] = coords[coords.length - 1];

  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${w} ${height}`}
      className={`w-24 shrink-0 overflow-visible ${className}`}
      style={{ height }}
    >
      <path d={areaPath} fill={color} fillOpacity="0.11" />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastX} cy={lastY} r="2.5" fill={color} />
    </svg>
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

/** Animates a numeric count once on initial appearance, respecting prefers-reduced-motion. */
export const AnimatedNumber: React.FC<{
  value: number;
  format?: (val: number) => string;
  className?: string;
  durationMs?: number;
}> = ({ value, format, className = '', durationMs = 460 }) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const hasAnimatedRef = useRef(false);
  const [display, setDisplay] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return safeTarget;
    }
    return 0;
  });

  useEffect(() => {
    if (
      hasAnimatedRef.current ||
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      hasAnimatedRef.current = true;
      setDisplay(safeTarget);
      return;
    }

    hasAnimatedRef.current = true;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(safeTarget * eased);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setDisplay(safeTarget);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [safeTarget, durationMs]);

  const text = format ? format(Math.round(display)) : String(Math.round(display));
  return <span className={`font-mono-tabular tabular-nums ${className}`}>{text}</span>;
};

export const AnimatedMoneyDisplay: React.FC<{
  amount: string | number;
  className?: string;
  direction?: 1 | -1;
}> = ({ amount, className = '', direction }) => {
  const numeric = typeof amount === 'number' ? amount : Number(String(amount).replace(/[^0-9.-]/g, '')) || 0;
  const prefix = direction === 1 ? '+' : direction === -1 ? '-' : '';
  return (
    <AnimatedNumber
      value={numeric}
      className={className}
      format={(v) => `${prefix}${formatRupiah(v)}`}
    />
  );
};

export const EmptyState: React.FC<{
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon: CustomIcon, title, description, actionLabel, onAction }) => {
  const IconComp = CustomIcon ?? Inbox;
  return (
    <div className="rukunin-panel-swap rukunin-card-info rukunin-motif-community border border-dashed border-[#C2D1C9] bg-white rounded-2xl py-12 px-6 text-center">
      <div className="mx-auto mb-3.5 w-11 h-11 rounded-xl bg-[#E8F3EE] border border-[#C7DFD3] text-[#173C35] flex items-center justify-center">
        <IconComp className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="text-base font-bold text-[#173C35] tracking-tight">{title}</h3>
      <p className="mt-1.5 text-sm text-[#52605A] max-w-md mx-auto leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 rukunin-btn-primary px-4 py-2.5 text-sm whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

/**
 * Floating Toast Notification Popup (replaces inline layout-shifting success/error banners).
 */
export const FloatingToast: React.FC<{
  message: string | null;
  tone?: 'success' | 'error';
  onClose: () => void;
  durationMs?: number;
}> = ({ message, tone = 'success', onClose, durationMs = 3600 }) => {
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(onClose, durationMs);
    return () => window.clearTimeout(timer);
  }, [message, durationMs, onClose]);

  if (!message || typeof document === 'undefined') return null;

  const isError = tone === 'error';
  return createPortal(
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed z-[1400] top-4 inset-x-3 sm:inset-x-auto sm:right-5 sm:top-5 flex justify-center sm:justify-end pointer-events-none"
    >
      <div
        key={`${tone}-${message}`}
        className={`pointer-events-auto rukunin-toast-enter relative overflow-hidden max-w-sm w-full sm:w-auto sm:min-w-[295px] rounded-2xl border px-4 py-3 shadow-[0_20px_44px_-14px_rgba(7,29,22,0.45)] flex items-start gap-3 ${
          isError
            ? 'bg-[#2B1417] border-[#F87171]/40 text-white'
            : 'bg-[#0E3B2E] border-[#5EBE97]/45 text-white'
        }`}
      >
        <span
          className={`rukunin-pop-in w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
            isError ? 'bg-[#DC2626]/30 text-[#FCA5A5]' : 'bg-[#5EBE97]/25 text-[#D6F7E8]'
          }`}
        >
          {isError ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-xs sm:text-[13px] font-semibold leading-snug text-white break-words">
            {message}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup notifikasi"
          className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center justify-center text-white/80 hover:text-white shrink-0 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
        <span
          aria-hidden="true"
          className={`rukunin-toast-bar absolute bottom-0 left-0 right-0 h-[2.5px] ${
            isError ? 'bg-[#F87171]' : 'bg-[#5EBE97]'
          }`}
          style={{ ['--toast-duration' as string]: `${durationMs}ms` }}
        />
      </div>
    </div>,
    document.body,
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
  zIndexClass?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-2xl', zIndexClass = 'z-[1100]' }) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const modalNode = (
    <div
      className={`rukunin-modal-backdrop fixed inset-0 ${zIndexClass} flex items-center justify-center bg-[#0D221E]/45 backdrop-blur-[3px] p-3.5 sm:p-4 overflow-y-auto`}
      role="dialog"
      aria-modal="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`rukunin-modal-panel w-full ${maxWidth} bg-white rounded-2xl border border-[#D4E0DA] max-h-[calc(100dvh-2rem)] my-auto flex flex-col overflow-hidden`}
        style={{ boxShadow: 'var(--shadow-modal)' }}
      >
        <div className="shrink-0 flex items-start justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 bg-[#F7FAF8] border-b border-[#E2EAE6]">
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-tight text-[#173C35]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#52605A] leading-relaxed">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-transparent text-[#52605A] hover:text-[#173C35] hover:bg-white hover:border-[#DCE5E0] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {children}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalNode, document.body);
  }
  return modalNode;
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
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md" zIndexClass="z-[1200]">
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
      <div className="mt-6 pt-4 border-t border-[#E6EEEA] flex flex-wrap items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="rukunin-btn-outline px-4 py-2 text-sm whitespace-nowrap"
        >
          Batal
        </button>
        <button
          type="button"
          disabled={!canSubmit || loading}
          onClick={() => onConfirm(requireReason ? reason.trim() : undefined)}
          className={`px-4 py-2 text-sm whitespace-nowrap disabled:opacity-50 ${
            danger ? 'rukunin-btn-danger' : 'rukunin-btn-primary'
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
          title="Pasang RuangRT di iPhone / iPad"
          maxWidth="max-w-sm"
        >
          <ol className="space-y-2.5 text-sm text-[#475569] list-decimal list-inside">
            <li>Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah Safari.</li>
            <li>Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</li>
            <li>Ketuk <strong>Tambah</strong> untuk membuka RuangRT seperti aplikasi native.</li>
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

export { GreenBotanicalBackdrop } from './BotanicalOrnaments.tsx';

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

export function usePagination<T>(items: T[], pageSize = 10) {
  const [page, setPage] = useState(1);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  return {
    page: safePage,
    setPage,
    pageSize,
    totalItems,
    totalPages,
    pageItems,
  };
}

export const PaginationBar: React.FC<{
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize?: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
}> = ({
  page,
  totalPages,
  totalItems,
  pageSize = 10,
  itemLabel = 'data',
  onPageChange,
}) => {
  if (totalItems <= pageSize || totalPages <= 1) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  const pageNumbers: Array<number | 'ellipsis'> = [];
  if (totalPages <= 5) {
    for (let i = 1; i <= totalPages; i++) pageNumbers.push(i);
  } else {
    pageNumbers.push(1);
    if (page > 3) pageNumbers.push('ellipsis');
    const from = Math.max(2, page - 1);
    const to = Math.min(totalPages - 1, page + 1);
    for (let i = from; i <= to; i++) pageNumbers.push(i);
    if (page < totalPages - 2) pageNumbers.push('ellipsis');
    pageNumbers.push(totalPages);
  }

  return (
    <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E2ECE7] bg-white px-4 py-3 text-xs">
      <p className="text-[#52655E] text-center sm:text-left tabular-nums">
        Menampilkan <span className="font-semibold text-[#0E3B2E]">{start}–{end}</span> dari{' '}
        <span className="font-semibold text-[#0E3B2E]">{totalItems}</span> {itemLabel}
      </p>

      <div className="flex items-center justify-center sm:justify-end gap-1.5 flex-wrap">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg border border-[#D7E4DD] bg-white font-semibold text-[#0E3B2E] hover:bg-[#F1F8F4] disabled:opacity-45 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Sebelumnya</span>
        </button>

        <div className="hidden sm:inline-flex items-center gap-1">
          {pageNumbers.map((num, idx) =>
            num === 'ellipsis' ? (
              <span key={`e-${idx}`} className="px-1.5 text-[#7A8F86]">
                …
              </span>
            ) : (
              <button
                key={num}
                type="button"
                onClick={() => onPageChange(num)}
                className={`min-w-[34px] min-h-[34px] px-2 rounded-lg font-semibold tabular-nums transition-colors cursor-pointer ${
                  num === page
                    ? 'bg-[#0E3B2E] text-white shadow-xs'
                    : 'border border-transparent text-[#335C4D] hover:border-[#D7E4DD] hover:bg-[#F1F8F4]'
                }`}
              >
                {num}
              </button>
            ),
          )}
        </div>

        <span className="sm:hidden px-2 font-semibold text-[#0E3B2E] tabular-nums">
          {page} / {totalPages}
        </span>

        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-lg border border-[#D7E4DD] bg-white font-semibold text-[#0E3B2E] hover:bg-[#F1F8F4] disabled:opacity-45 disabled:pointer-events-none transition-colors cursor-pointer"
        >
          <span>Berikutnya</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
