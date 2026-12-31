import React, { useMemo, useRef } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { CheckCircle2, Download, QrCode, Zap } from 'lucide-react';
import { generateDynamicQris, validateQrisPayload } from '../lib/qris.ts';

function formatRupiahLocal(val: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(val)));
}

export interface DynamicQrisCardProps {
  qrisPayload: string | null | undefined;
  qrisImageUrl: string | null | undefined;
  qrisLabel?: string | null;
  amountRupiah: number;
  tenantName?: string;
  compact?: boolean;
  bankAccountInfo?: string | null;
  onCopyAmount?: () => void;
  copiedAmount?: boolean;
}

export const DynamicQrisCard: React.FC<DynamicQrisCardProps> = ({
  qrisPayload,
  qrisImageUrl,
  qrisLabel,
  amountRupiah,
  tenantName,
  compact = false,
  bankAccountInfo,
}) => {
  const qrWrapRef = useRef<HTMLDivElement | null>(null);

  const normalizedAmount = Math.max(0, Math.round(Number(amountRupiah) || 0));

  const qrisMeta = useMemo(() => {
    if (!qrisPayload) return null;
    const info = validateQrisPayload(qrisPayload);
    return info.valid ? info : null;
  }, [qrisPayload]);

  const dynamicPayload = useMemo(() => {
    if (!qrisPayload || normalizedAmount <= 0) return null;
    return generateDynamicQris(qrisPayload, normalizedAmount);
  }, [qrisPayload, normalizedAmount]);

  const displayTitle = qrisLabel?.trim() || qrisMeta?.merchantName || tenantName || 'QRIS Kas RT';

  const handleDownloadDynamicPng = () => {
    const sourceCanvas = qrWrapRef.current?.querySelector('canvas');
    if (!sourceCanvas || !dynamicPayload) return;

    const width = 760;
    const height = 960;
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    // White card background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Midnight Emerald header bar
    ctx.fillStyle = '#0E3B2E';
    ctx.fillRect(0, 0, width, 150);

    ctx.fillStyle = '#D6F7E8';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('QRIS DINAMIS · NOMINAL OTOMATIS', width / 2, 54);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px system-ui, -apple-system, sans-serif';
    const titleClipped = displayTitle.length > 34 ? `${displayTitle.slice(0, 34)}...` : displayTitle;
    ctx.fillText(titleClipped, width / 2, 102);

    if (qrisMeta?.nmid) {
      ctx.fillStyle = '#A7E8CC';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(`NMID: ${qrisMeta.nmid}`, width / 2, 132);
    }

    // Crisp QR code with generous white quiet zone
    const qrSize = 520;
    const qrX = (width - qrSize) / 2;
    const qrY = 188;
    ctx.strokeStyle = '#DCECE4';
    ctx.lineWidth = 3;
    ctx.strokeRect(qrX - 14, qrY - 14, qrSize + 28, qrSize + 28);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sourceCanvas, qrX, qrY, qrSize, qrSize);

    // Nominal pill box
    ctx.fillStyle = '#ECFDF5';
    ctx.fillRect(90, 748, width - 180, 106);
    ctx.strokeStyle = '#2E7D5B';
    ctx.lineWidth = 2;
    ctx.strokeRect(90, 748, width - 180, 106);

    ctx.fillStyle = '#174D38';
    ctx.font = '600 19px system-ui, -apple-system, sans-serif';
    ctx.fillText('TOTAL PEMBAYARAN OTOMATIS', width / 2, 784);

    ctx.fillStyle = '#071D16';
    ctx.font = 'bold 42px system-ui, -apple-system, sans-serif';
    ctx.fillText(formatRupiahLocal(normalizedAmount), width / 2, 834);

    ctx.fillStyle = '#475569';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText('Scan via DANA, GoPay, OVO, ShopeePay, BCA, BRI, Mandiri, BSI & SeaBank', width / 2, 908);

    const link = document.createElement('a');
    link.download = `qris-dinamis-${normalizedAmount}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
  };

  if (dynamicPayload) {
    return (
      <div className="rounded-xl border border-[#86EFAC] bg-[#F0FDF4]/85 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0E3B2E] text-white flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-bold text-[#0E3B2E] truncate">{displayTitle}</p>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#0E3B2E] px-2 py-0.5 text-[10px] font-bold text-[#D6F7E8]">
                  <CheckCircle2 className="w-3 h-3" />
                  QRIS Dinamis
                </span>
              </div>
              <p className="text-[11px] text-[#335C4D] mt-0.5">
                Nominal <strong>{formatRupiahLocal(normalizedAmount)}</strong> terisi otomatis saat di-scan
                {qrisMeta?.merchantCity ? ` · ${qrisMeta.merchantCity}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadDynamicPng}
            className="inline-flex items-center gap-1 rounded-lg border border-[#2E7D5B]/30 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0E3B2E] hover:bg-[#ECFDF5] shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Simpan QR
          </button>
        </div>

        <div className="flex flex-col items-center">
          <div
            ref={qrWrapRef}
            className="rounded-2xl border border-[#DCECE4] bg-white p-3 shadow-xs inline-flex flex-col items-center"
          >
            <QRCodeCanvas
              value={dynamicPayload}
              size={compact ? 184 : 228}
              level="M"
              includeMargin
              bgColor="#FFFFFF"
              fgColor="#071D16"
            />
            <div className="mt-1.5 text-center">
              <p className="text-[11px] font-bold text-[#0E3B2E] tabular-nums">
                {formatRupiahLocal(normalizedAmount)}
              </p>
              {qrisMeta?.nmid && (
                <p className="text-[10px] text-[#64748B] font-mono">NMID: {qrisMeta.nmid}</p>
              )}
            </div>
          </div>
          <p className="mt-2 text-[11px] text-center text-[#475569]">
            Scan lewat DANA, GoPay, OVO, ShopeePay, atau m-Banking — nominal langsung terkunci.
          </p>
        </div>

        {bankAccountInfo && (
          <p className="text-[11px] text-[#475569]">
            Alternatif rekening: <span className="font-medium text-[#1E293B]">{bankAccountInfo}</span>
          </p>
        )}
      </div>
    );
  }

  if (qrisImageUrl) {
    return (
      <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/70 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#173C35]/10 text-[#173C35] flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1E293B] truncate">{displayTitle}</p>
              <p className="text-[11px] text-[#475569]">
                QRIS Statis · masukkan nominal {formatRupiahLocal(normalizedAmount)} saat scan
              </p>
            </div>
          </div>
          <a
            href={qrisImageUrl}
            download="qris-iuran-rt.jpg"
            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#173C35] hover:bg-[#F8FAFC] shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Simpan QR
          </a>
        </div>

        <div className="flex justify-center">
          <img
            src={qrisImageUrl}
            alt={displayTitle}
            className="max-h-64 w-auto rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-sm object-contain"
          />
        </div>

        {bankAccountInfo && (
          <p className="text-[11px] text-[#475569]">
            Alternatif rekening: <span className="font-medium text-[#1E293B]">{bankAccountInfo}</span>
          </p>
        )}
      </div>
    );
  }

  return null;
};
