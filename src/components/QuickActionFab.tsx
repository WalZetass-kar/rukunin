import React, { useEffect, useState } from 'react';
import {
  CalendarClock,
  CreditCard,
  FileText,
  MapPin,
  MessageSquareWarning,
  Plus,
  Radio,
  Receipt,
  Siren,
} from 'lucide-react';

export type QuickActionTarget =
  | 'sos'
  | 'ptt'
  | 'payments'
  | 'bills'
  | 'letters'
  | 'house_map'
  | 'complaints'
  | 'ronda';

export interface QuickActionItem {
  id: QuickActionTarget;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  danger?: boolean;
  onClick: () => void;
}

export const QuickActionFab: React.FC<{
  mode?: 'admin' | 'resident';
  onNavigate: (target: QuickActionTarget) => void;
  bottomClassName?: string;
}> = ({ mode = 'admin', onNavigate, bottomClassName = 'bottom-5 lg:bottom-6' }) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const actions: QuickActionItem[] =
    mode === 'resident'
      ? [
          { id: 'sos', label: 'SOS Darurat', icon: Siren, danger: true, onClick: () => onNavigate('sos') },
          { id: 'ptt', label: 'Walkie-Talkie', icon: Radio, onClick: () => onNavigate('ptt') },
          { id: 'bills', label: 'Bayar Iuran', icon: Receipt, onClick: () => onNavigate('bills') },
          { id: 'letters', label: 'Surat Pengantar', icon: FileText, onClick: () => onNavigate('letters') },
          { id: 'complaints', label: 'Lapor Warga', icon: MessageSquareWarning, onClick: () => onNavigate('complaints') },
          { id: 'ronda', label: 'Piket Ronda', icon: CalendarClock, onClick: () => onNavigate('ronda') },
        ]
      : [
          { id: 'sos', label: 'SOS Darurat', icon: Siren, danger: true, onClick: () => onNavigate('sos') },
          { id: 'ptt', label: 'Walkie-Talkie', icon: Radio, onClick: () => onNavigate('ptt') },
          { id: 'payments', label: 'Verifikasi Iuran', icon: CreditCard, onClick: () => onNavigate('payments') },
          { id: 'letters', label: 'Surat Pengantar', icon: FileText, onClick: () => onNavigate('letters') },
          { id: 'house_map', label: 'Peta Rumah Warga', icon: MapPin, onClick: () => onNavigate('house_map') },
          { id: 'ronda', label: 'Jadwal & Check-in Ronda', icon: CalendarClock, onClick: () => onNavigate('ronda') },
        ];

  return (
    <>
      {open && (
        <div
          aria-hidden="true"
          onClick={() => setOpen(false)}
          className="no-print rukunin-modal-backdrop fixed inset-0 z-40 bg-[#071D16]/25 backdrop-blur-[2px]"
        />
      )}

      <div className={`no-print fixed right-4 lg:right-6 z-50 flex flex-col items-end gap-2.5 ${bottomClassName}`}>
        {open && (
          <div className="flex flex-col items-end gap-2 mb-1">
            {actions.map((act, idx) => {
              const Icon = act.icon;
              const reverseIdx = actions.length - 1 - idx;
              return (
                <button
                  key={act.id}
                  type="button"
                  style={{ ['--fab-idx' as string]: reverseIdx }}
                  onClick={() => {
                    setOpen(false);
                    act.onClick();
                  }}
                  className={`rukunin-fab-item group inline-flex items-center gap-2.5 pl-3.5 pr-2.5 py-2.5 rounded-2xl border text-xs font-bold shadow-[0_10px_24px_-8px_rgba(7,29,22,0.28)] ${
                    act.danger
                      ? 'border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B]'
                      : 'border-[#CFEBD9] bg-white hover:bg-[#EBF9F2] hover:border-[#5EBE97] text-[#0E3B2E]'
                  }`}
                >
                  <span className="whitespace-nowrap">{act.label}</span>
                  <span
                    className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                      act.danger ? 'bg-[#DC2626] text-white' : 'bg-[#D6F7E8] text-[#0E3B2E]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${act.danger ? 'text-white' : 'text-[#2E7D5B]'}`} />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          aria-expanded={open}
          aria-label={open ? 'Tutup menu aksi cepat' : 'Buka menu aksi cepat'}
          className={`h-14 px-4 rounded-2xl shadow-[0_14px_30px_-8px_rgba(7,29,22,0.5)] border border-[#5EBE97]/40 inline-flex items-center justify-center gap-2 font-bold text-xs text-white transition-all duration-200 ${
            open
              ? 'bg-[#071D16] ring-2 ring-[#5EBE97]/40'
              : 'bg-[#0E3B2E] hover:bg-[#174D38] hover:-translate-y-0.5'
          }`}
        >
          <span className={`inline-flex transition-transform duration-250 ${open ? 'rotate-45' : 'rotate-0'}`}>
            <Plus className="w-5 h-5" />
          </span>
          <span className="hidden sm:inline">{open ? 'Tutup' : 'Aksi Cepat'}</span>
        </button>
      </div>
    </>
  );
};
