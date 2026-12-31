import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  QrCode,
  Save,
  ScanLine,
  Trash2,
  Zap,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { uploadImageAndGetUrl } from '../lib/image.ts';
import { normalizeStaticQris, validateQrisPayload } from '../lib/qris.ts';
import { decodeQrisFromImageSource } from '../lib/qrisDecode.ts';
import { DynamicQrisCard } from './DynamicQrisCard.tsx';
import { ListRowsSkeleton } from './Skeletons.tsx';
import { FloatingToast } from './UIPrimitives.tsx';

export interface TenantPaymentSettings {
  qrisImageUrl: string | null;
  qrisLabel: string | null;
  qrisPayload?: string | null;
  bankAccountInfo: string | null;
}

export const QrisSettingsCard: React.FC<{
  tenantName: string;
  canEdit: boolean;
  onSaved?: () => void;
  embedded?: boolean;
}> = ({ tenantName, canEdit, onSaved, embedded = false }) => {
  const [qrisImageUrl, setQrisImageUrl] = useState<string | null>(null);
  const [qrisLabel, setQrisLabel] = useState('');
  const [qrisPayload, setQrisPayload] = useState('');
  const [bankAccountInfo, setBankAccountInfo] = useState('');
  const [previewAmount, setPreviewAmount] = useState('50000');
  const [showManualPayload, setShowManualPayload] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiJson<{ paymentSettings: TenantPaymentSettings }>('/api/v1/tenant/payment-settings')
      .then((res) => {
        if (!active) return;
        setQrisImageUrl(res.paymentSettings?.qrisImageUrl ?? null);
        setQrisLabel(res.paymentSettings?.qrisLabel ?? '');
        setQrisPayload(res.paymentSettings?.qrisPayload ?? '');
        setBankAccountInfo(res.paymentSettings?.bankAccountInfo ?? '');
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan QRIS.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const payloadValidation = useMemo(() => {
    const trimmed = qrisPayload.trim();
    if (!trimmed) return null;
    return validateQrisPayload(trimmed);
  }, [qrisPayload]);

  const handleUploadQris = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Gambar QRIS harus berformat PNG, JPG, atau WebP.');
      return;
    }
    setError(null);
    setNotice(null);
    setDecoding(true);
    try {
      const [imageUrl, decoded] = await Promise.all([
        uploadImageAndGetUrl(file, {
          maxDim: 1080,
          quality: 0.9,
          preferPng: true,
          folder: 'qris',
        }),
        decodeQrisFromImageSource(file),
      ]);

      setQrisImageUrl(imageUrl);
      if (decoded) {
        setQrisPayload(decoded.payload);
        if (!qrisLabel.trim()) {
          setQrisLabel(decoded.info.merchantName || `QRIS Kas ${tenantName}`);
        }
        setNotice(
          `QRIS Dinamis aktif otomatis! Merchant terdeteksi: ${decoded.info.merchantName || tenantName}. Jangan lupa klik Simpan.`,
        );
      } else {
        if (!qrisLabel.trim()) {
          setQrisLabel(`QRIS Kas ${tenantName}`);
        }
        setNotice(
          'Gambar QRIS terunggah sebagai QRIS statis. Untuk mengaktifkan nominal otomatis (QRIS dinamis), unggah gambar QR yang lebih tajam atau tempel kode QRIS di bagian lanjutan.',
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
    } finally {
      setDecoding(false);
    }
  };

  const handleRescanExistingImage = async () => {
    if (!qrisImageUrl || decoding) return;
    setError(null);
    setNotice(null);
    setDecoding(true);
    try {
      const decoded = await decodeQrisFromImageSource(qrisImageUrl);
      if (decoded) {
        setQrisPayload(decoded.payload);
        if (!qrisLabel.trim() && decoded.info.merchantName) {
          setQrisLabel(decoded.info.merchantName);
        }
        setNotice(
          `Berhasil memindai QRIS statis (${decoded.info.merchantName || 'Merchant Valid'})! Klik Simpan untuk mengaktifkan QRIS Dinamis.`,
        );
      } else {
        setError(
          'Kode QR tidak terbaca jelas dari gambar ini. Silakan unggah tangkapan layar QRIS asli atau tempel payload QRIS di bagian lanjutan.',
        );
      }
    } finally {
      setDecoding(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;

    const trimmedPayload = qrisPayload.trim();
    let normalizedPayload: string | null = null;
    if (trimmedPayload) {
      const normalized = normalizeStaticQris(trimmedPayload);
      if (!normalized) {
        setError('Kode string QRIS tidak valid. Periksa kembali atau kosongkan jika ingin menggunakan QRIS statis biasa.');
        return;
      }
      normalizedPayload = normalized.payload;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiJson<{ paymentSettings: TenantPaymentSettings }>(
        '/api/v1/tenant/payment-settings',
        {
          method: 'PATCH',
          body: JSON.stringify({
            qrisImageUrl,
            qrisLabel: qrisLabel.trim() || null,
            qrisPayload: normalizedPayload,
            bankAccountInfo: bankAccountInfo.trim() || null,
          }),
        },
      );
      setQrisImageUrl(res.paymentSettings?.qrisImageUrl ?? null);
      setQrisLabel(res.paymentSettings?.qrisLabel ?? '');
      setQrisPayload(res.paymentSettings?.qrisPayload ?? '');
      setBankAccountInfo(res.paymentSettings?.bankAccountInfo ?? '');
      setNotice(
        res.paymentSettings?.qrisPayload
          ? 'Pengaturan QRIS Dinamis & rekening pembayaran berhasil disimpan!'
          : 'Pengaturan QRIS & rekening pembayaran warga berhasil disimpan.',
      );
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan QRIS.');
    } finally {
      setSaving(false);
    }
  };

  const wrapperClass = embedded
    ? 'space-y-4'
    : 'w-full rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-6 space-y-5';

  if (loading) {
    return <ListRowsSkeleton rows={3} label="Memuat pengaturan QRIS..." />;
  }

  return (
    <form onSubmit={handleSave} className={wrapperClass}>
      {!embedded && (
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
          <div>
            <h2 className="text-base font-bold text-[#173C35] flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#2E765D]" />
              <span>QRIS Dinamis & Rekening Pembayaran Warga</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Unggah foto QRIS statis RT (DANA Bisnis, GoPay Merchant, BRI, BCA, Mandiri, dll.) — RuangRT otomatis mengubahnya menjadi <strong>QRIS Dinamis</strong> sehingga nominal iuran terisi otomatis saat warga scan.
            </p>
          </div>
        </div>
      )}

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />
      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-3.5 py-2.5 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left: Form Inputs & Dropzone */}
        <div className="lg:col-span-7 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">
              Nama Merchant / Sumber QRIS
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={qrisLabel}
              onChange={(e) => setQrisLabel(e.target.value)}
              placeholder="Contoh: QRIS Kas RT 01 Perumahan Indah Sari"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-[#F5F7F4]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-medium text-[#1F2937]">
                Upload Gambar QRIS Statis (Auto-Konversi ke QRIS Dinamis)
              </label>
              {qrisImageUrl && !qrisPayload.trim() && canEdit && (
                <button
                  type="button"
                  disabled={decoding}
                  onClick={() => void handleRescanExistingImage()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E7D5B] hover:underline cursor-pointer"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  <span>{decoding ? 'Memindai...' : 'Pindai Ulang ke Dinamis'}</span>
                </button>
              )}
            </div>
            {canEdit ? (
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#2E765D] hover:bg-[#F5F7F4] p-5 cursor-pointer transition-colors text-center">
                <ImagePlus className="w-6 h-6 text-[#2E765D]" />
                <div className="text-xs">
                  <span className="font-semibold text-[#173C35]">
                    {decoding
                      ? 'Mengunggah & memindai kode QRIS...'
                      : qrisImageUrl
                        ? 'Klik untuk ganti gambar QRIS'
                        : 'Klik untuk pilih gambar QRIS'}
                  </span>
                  <p className="text-[#64748B] mt-0.5">
                    PNG/JPG/WebP dari DANA Bisnis, GoPay Merchant, atau m-Banking · otomatis diekstrak ke QRIS Dinamis
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadQris}
                  disabled={decoding}
                  className="hidden"
                />
              </label>
            ) : (
              <p className="text-xs text-[#64748B]">
                Hanya Ketua RT atau Bendahara yang dapat mengunggah gambar QRIS.
              </p>
            )}
          </div>

          {/* Dynamic QRIS Detection Status Banner */}
          {payloadValidation?.valid ? (
            <div className="rounded-xl border border-[#86EFAC] bg-[#ECFDF5] px-3.5 py-2.5 text-xs text-[#0E3B2E] flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold">Mode QRIS Dinamis Aktif (Nominal Otomatis)</p>
                <p className="text-[11px] text-[#335C4D] mt-0.5">
                  Merchant: <strong>{payloadValidation.merchantName || 'Valid'}</strong>
                  {payloadValidation.merchantCity ? ` · ${payloadValidation.merchantCity}` : ''}
                  {payloadValidation.nmid ? ` · NMID ${payloadValidation.nmid}` : ''}
                </p>
              </div>
            </div>
          ) : payloadValidation && !payloadValidation.valid ? (
            <div className="rounded-xl border border-[#FCA5A5] bg-red-50 px-3.5 py-2.5 text-xs text-[#B91C1C]">
              <strong>Payload QRIS tidak valid:</strong> {payloadValidation.error}
            </div>
          ) : null}

          {/* Optional Advanced Manual Payload Box */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/70">
            <button
              type="button"
              onClick={() => setShowManualPayload((v) => !v)}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[#334155] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#2E7D5B]" />
                <span>Kode Payload QRIS Statis (Opsional / Input Manual)</span>
              </span>
              {showManualPayload ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showManualPayload && (
              <div className="px-3.5 pb-3.5 space-y-2 border-t border-[#E2E8F0] pt-2.5">
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={qrisPayload}
                  onChange={(e) => setQrisPayload(e.target.value)}
                  placeholder="Contoh: 00020101021126610014COM.GO-JEK.WWW...5802ID5918KAS RT 01 INDAH SARI...6304XXXX"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-mono disabled:bg-[#F5F7F4]"
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                  <span>Otomatis terisi saat upload foto QRIS yang jelas, atau tempel string EMVCo di sini.</span>
                  {canEdit && qrisPayload.trim() && (
                    <button
                      type="button"
                      onClick={() => setQrisPayload('')}
                      className="text-[#DC2626] font-semibold hover:underline shrink-0 cursor-pointer"
                    >
                      Hapus Payload
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#64748B]" />
              <span>Info Rekening Bank / E-Wallet Alternatif (Opsional)</span>
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={bankAccountInfo}
              onChange={(e) => setBankAccountInfo(e.target.value)}
              placeholder="Contoh: BRI 1234-01-000123-53-1 a.n. Kas RT 01 · atau DANA 0852-xxxx-xxxx"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-[#F5F7F4]"
            />
          </div>
        </div>

        {/* Right: Live Resident QRIS Preview + Dynamic Simulator */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5F7F4] p-4 flex flex-col items-center text-center space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2E765D]">
              {payloadValidation?.valid ? 'Pratinjau QRIS Dinamis Warga' : 'Pratinjau Tampilan Warga'}
            </p>

            {payloadValidation?.valid ? (
              <div className="w-full space-y-3 text-left">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#DCECE4] bg-white px-3 py-2">
                  <label className="text-[11px] font-semibold text-[#335C4D] shrink-0">
                    Uji Nominal (Rp):
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={1000}
                    value={previewAmount}
                    onChange={(e) => setPreviewAmount(e.target.value)}
                    className="w-28 rounded-md border border-[#CBD5E1] px-2 py-1 text-right text-xs font-bold text-[#0E3B2E] tabular-nums"
                  />
                </div>
                <DynamicQrisCard
                  qrisPayload={qrisPayload}
                  qrisImageUrl={qrisImageUrl}
                  qrisLabel={qrisLabel}
                  amountRupiah={Math.max(1000, Number(previewAmount) || 50000)}
                  tenantName={tenantName}
                  compact
                />
              </div>
            ) : qrisImageUrl ? (
              <div className="w-full max-w-[240px] rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs space-y-2">
                <p className="text-xs font-bold text-[#173C35] truncate">
                  {qrisLabel.trim() || tenantName}
                </p>
                <img
                  src={qrisImageUrl}
                  alt="Pratinjau QRIS Kas RT"
                  className="w-full aspect-square object-contain rounded-lg border border-[#F1F5F9] bg-white"
                />
                <p className="text-[11px] text-[#64748B]">
                  Mode QRIS Statis — warga memasukkan nominal manual saat scan
                </p>
              </div>
            ) : (
              <div className="w-full rounded-xl border border-dashed border-[#CBD5E1] bg-white/80 p-6 flex flex-col items-center justify-center text-center">
                <QrCode className="w-8 h-8 text-[#94A3B8]" />
                <p className="mt-2 text-xs font-medium text-[#475569]">Belum ada QRIS RT</p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  Unggah gambar QRIS statis RT agar RuangRT otomatis menghasilkan QRIS Dinamis sesuai nominal iuran warga.
                </p>
              </div>
            )}

            {(qrisImageUrl || qrisPayload.trim()) && canEdit && (
              <button
                type="button"
                onClick={() => {
                  setQrisImageUrl(null);
                  setQrisPayload('');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus QRIS</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {canEdit && (
        <div className="pt-3 border-t border-[#E6EEEA] flex justify-end">
          <button
            type="submit"
            disabled={saving || decoding}
            className="rukunin-btn-primary w-full sm:w-auto min-h-[44px] px-5 py-2.5 disabled:opacity-50 text-sm"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan QRIS'}</span>
          </button>
        </div>
      )}
    </form>
  );
};
