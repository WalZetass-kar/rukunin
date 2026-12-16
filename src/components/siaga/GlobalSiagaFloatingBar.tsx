import React from 'react';
import { Radio, Siren, Volume2, VolumeX, X } from 'lucide-react';

interface GlobalSiagaFloatingBarProps {
  receivingFrom: string | null;
  activeSosBanner: { title: string; senderName: string } | null;
  audioUnlocked: boolean;
  audioMuted: boolean;
  onUnlockAudio: () => void;
  onToggleMute: () => void;
  onDismissSos: () => void;
  onOpenSiagaSos: () => void;
}

export const GlobalSiagaFloatingBar: React.FC<GlobalSiagaFloatingBarProps> = ({
  receivingFrom,
  activeSosBanner,
  audioUnlocked,
  audioMuted,
  onUnlockAudio,
  onToggleMute,
  onDismissSos,
  onOpenSiagaSos,
}) => {
  return (
    <div className="no-print fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2 max-w-sm">
      {activeSosBanner && (
        <div className="rounded-xl border border-[#DC2626] bg-[#FEF2F2] text-[#991B1B] p-3.5 shadow-lg flex items-start gap-3">
          <Siren className="w-5 h-5 text-[#DC2626] shrink-0 animate-pulse mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-[#DC2626]">SOS Darurat</p>
            <p className="text-sm font-bold truncate">{activeSosBanner.title}</p>
            <p className="text-xs text-[#7F1D1D]">Dari {activeSosBanner.senderName}</p>
            <button
              type="button"
              onClick={onOpenSiagaSos}
              className="mt-2 px-3 py-1 rounded-lg bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C]"
            >
              Respon SOS
            </button>
          </div>
          <button
            type="button"
            onClick={onDismissSos}
            aria-label="Tutup banner SOS"
            className="p-1 text-[#991B1B]/70 hover:text-[#991B1B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {receivingFrom && (
        <div className="rounded-full bg-[#173C35] text-white px-4 py-2 shadow-lg flex items-center gap-2 text-xs font-semibold">
          <Radio className="w-4 h-4 text-[#A7F3D0] animate-pulse" />
          <span>Walkie-Talkie: {receivingFrom}</span>
        </div>
      )}

      <div className="flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 shadow-sm text-xs">
        {!audioUnlocked ? (
          <button
            type="button"
            onClick={onUnlockAudio}
            className="inline-flex items-center gap-1.5 font-semibold text-[#173C35] hover:text-[#2E765D]"
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Aktifkan Suara Siaga</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center gap-1.5 font-medium text-[#173C35]"
            title={audioMuted ? 'Bunyikan Walkie-Talkie' : 'Bisukan Walkie-Talkie'}
          >
            {audioMuted ? (
              <>
                <VolumeX className="w-3.5 h-3.5 text-[#DC2626]" />
                <span>Siaga Dibisukan</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5 text-[#2E765D]" />
                <span>Siaga Aktif</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
