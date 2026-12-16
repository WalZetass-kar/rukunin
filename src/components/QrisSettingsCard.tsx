import React, { useEffect, useState } from 'react';
import { Building2, ImagePlus, QrCode, Save, Trash2 } from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { uploadImageAndGetUrl } from '../lib/image.ts';
import { ListRowsSkeleton } from './Skeletons.tsx';

export interface TenantPaymentSettings {
  qrisImageUrl: string | null;
  qrisLabel: string | null;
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
  const [bankAccountInfo, setBankAccountInfo] = useState('');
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

  const handleUploadQris = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Gambar QRIS harus berformat PNG, JPG, atau WebP.');
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const imageUrl = await uploadImageAndGetUrl(file, {
        maxDim: 1080,
        quality: 0.9,
        preferPng: true,
        folder: 'qris',
      });
      setQrisImageUrl(imageUrl);
      if (!qrisLabel.trim()) {
        setQrisLabel(`QRIS Kas ${tenantName}`);
      }
      setNotice('Gambar QRIS berhasil diunggah dan dikonversi menjadi tautan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses gambar QRIS.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;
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
            bankAccountInfo: bankAccountInfo.trim() || null,
          }),
        },
      );
      setQrisImageUrl(res.paymentSettings?.qrisImageUrl ?? null);
      setQrisLabel(res.paymentSettings?.qrisLabel ?? '');
      setBankAccountInfo(res.paymentSettings?.bankAccountInfo ?? '');
      setNotice('Pengaturan QRIS & rekening pembayaran warga berhasil disimpan.');
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan QRIS.');
    } finally {
      setSaving(false);
    }
  };

  const wrapperClass = embedded
    ? 'space-y-4'
    : 'w-full rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5';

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
              <span>QRIS & Rekening Pembayaran Warga</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Unggah gambar QRIS (dari DANA, DANA Bisnis, GoPay Merchant, atau bank) agar warga bisa langsung scan & bayar iuran.
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-[#2E765D]/30 bg-[#ECFDF5] px-3.5 py-2.5 text-xs text-[#173C35]">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-3.5 py-2.5 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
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
              placeholder="Contoh: DANA Bisnis — Kas RT 05 Taman Harmoni"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-[#F5F7F4]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">
              Upload Gambar QRIS (DANA / DANA Bisnis / Bank)
            </label>
            {canEdit ? (
              <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#2E765D] hover:bg-[#F5F7F4] p-5 cursor-pointer transition-colors text-center">
                <ImagePlus className="w-6 h-6 text-[#2E765D]" />
                <div className="text-xs">
                  <span className="font-semibold text-[#173C35]">
                    {qrisImageUrl ? 'Klik untuk ganti gambar QRIS' : 'Klik untuk pilih gambar QRIS'}
                  </span>
                  <p className="text-[#64748B] mt-0.5">
                    Mendukung PNG, JPG, atau WebP langsung dari unduhan DANA / DANA Bisnis
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadQris}
                  className="hidden"
                />
              </label>
            ) : (
              <p className="text-xs text-[#64748B]">
                Hanya Ketua RT atau Bendahara yang dapat mengunggah gambar QRIS.
              </p>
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
              placeholder="Contoh: BCA 1234567890 a.n. Bendahara RT 05 · atau DANA 0812-xxxx-xxxx"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-[#F5F7F4]"
            />
          </div>
        </div>

        {/* Right: Live Resident QRIS Preview */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F5F7F4] p-4 flex flex-col items-center text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2E765D]">
              Pratinjau Tampilan Warga
            </p>
            {qrisImageUrl ? (
              <div className="mt-3 w-full max-w-[240px] rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-xs space-y-2">
                <p className="text-xs font-bold text-[#173C35] truncate">
                  {qrisLabel.trim() || tenantName}
                </p>
                <img
                  src={qrisImageUrl}
                  alt="Pratinjau QRIS Kas RT"
                  className="w-full aspect-square object-contain rounded-lg border border-[#F1F5F9] bg-white"
                />
                <p className="text-[11px] text-[#64748B]">
                  Scan lewat DANA, GoPay, OVO, ShopeePay, atau m-Banking
                </p>
              </div>
            ) : (
              <div className="mt-3 w-full rounded-xl border border-dashed border-[#CBD5E1] bg-white/80 p-6 flex flex-col items-center justify-center text-center">
                <QrCode className="w-8 h-8 text-[#94A3B8]" />
                <p className="mt-2 text-xs font-medium text-[#475569]">Belum ada gambar QRIS</p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  Unggah kode QR dari DANA / DANA Bisnis agar warga dapat membayar via QRIS.
                </p>
              </div>
            )}

            {qrisImageUrl && canEdit && (
              <button
                type="button"
                onClick={() => setQrisImageUrl(null)}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#DC2626] hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus Gambar QRIS</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {canEdit && (
        <div className="pt-3 border-t border-[#F1F5F9] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#173C35] hover:bg-[#1f4f46] disabled:opacity-50 text-white text-sm font-medium transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan QRIS'}</span>
          </button>
        </div>
      )}
    </form>
  );
};
