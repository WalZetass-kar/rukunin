import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Database, Download, FileJson, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { apiJson, getActiveAuthToken } from '../lib/firebase.ts';
import { FloatingToast } from './UIPrimitives.tsx';

interface BackupCounts {
  households?: number;
  residents?: number;
  invoices?: number;
  payments?: number;
  ledger_entries?: number;
  letters?: number;
  reports?: number;
  guests?: number;
  ronda_checkins?: number;
  polls?: number;
  inventory_assets?: number;
}

const CSV_DATASETS = [
  { id: 'households', label: 'Data Rumah & Koordinat' },
  { id: 'residents', label: 'Data Warga' },
  { id: 'letters', label: 'Arsip Surat Pengantar' },
  { id: 'reports', label: 'Laporan Pengaduan Warga' },
  { id: 'guests', label: 'Buku Tamu 1×24 Jam' },
  { id: 'ronda', label: 'Presensi Piket Ronda' },
  { id: 'inventory', label: 'Inventaris Aset RT' },
];

export const BackupArchivePanel: React.FC<{ canExport: boolean }> = ({ canExport }) => {
  const [counts, setCounts] = useState<BackupCounts>({});
  const [loading, setLoading] = useState(true);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    if (!canExport) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiJson<{ counts: BackupCounts }>('/api/v1/backup/summary');
      setCounts(res.counts ?? {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan arsip RT.');
    } finally {
      setLoading(false);
    }
  }, [canExport]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleDownload = async (dataset: string) => {
    setDownloadingKey(dataset);
    setError(null);
    setNotice(null);
    try {
      const token = await getActiveAuthToken();
      if (!token) throw new Error('Sesi autentikasi berakhir. Silakan masuk ulang.');

      const url = `/api/v1/backup/export?dataset=${encodeURIComponent(dataset)}`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error?.message || `Gagal mengunduh arsip (HTTP ${res.status}).`);
      }

      const blob = await res.blob();
      const cd = res.headers.get('Content-Disposition') || '';
      const match = /filename="([^"]+)"/.exec(cd);
      const filename = match?.[1] || (dataset === 'all' ? 'Arsip-RuangRT.json' : `RuangRT-${dataset}.csv`);

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);

      setNotice(`Berhasil mengunduh arsip "${filename}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekspor arsip.');
    } finally {
      setDownloadingKey(null);
    }
  };

  if (!canExport) {
    return (
      <div className="rounded-2xl border border-[#DCE6E1] bg-white p-5 text-xs text-[#52605A]">
        Hanya <strong>Ketua RT</strong> atau <strong>Bendahara</strong> yang dapat mengunduh backup arsip lengkap RT.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-xs text-[#991B1B] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="font-bold underline">
            Tutup
          </button>
        </div>
      )}

      {/* Full JSON Archive Card */}
      <div className="rukunin-stagger-item rukunin-stagger-1 rukunin-card-interactive rukunin-card-info rounded-2xl border bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#D6F7E8] text-[#0E3B2E] flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#173C35]">Backup Lengkap Database RT (JSON)</h2>
              <p className="text-xs text-[#52605A] mt-0.5 leading-relaxed">
                Unduh seluruh arsip lingkungan RT Anda (warga, rumah, kas, iuran, surat, laporan, buku tamu, ronda, voting, dan inventaris) dalam 1 file arsip terisolasi khusus RT ini.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={downloadingKey !== null}
            onClick={() => void handleDownload('all')}
            className="rukunin-btn-primary min-h-[42px] px-5 text-xs shrink-0 disabled:opacity-60"
          >
            <FileJson className="w-4 h-4 shrink-0" />
            <span>{downloadingKey === 'all' ? 'Menyiapkan Arsip...' : 'Unduh Backup Lengkap (.JSON)'}</span>
          </button>
        </div>

        {!loading && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-2">
            {[
              { label: 'Rumah', value: counts.households ?? 0 },
              { label: 'Warga', value: counts.residents ?? 0 },
              { label: 'Tagihan', value: counts.invoices ?? 0 },
              { label: 'Pembayaran', value: counts.payments ?? 0 },
              { label: 'Surat', value: counts.letters ?? 0 },
              { label: 'Laporan', value: counts.reports ?? 0 },
              { label: 'Buku Tamu', value: counts.guests ?? 0 },
              { label: 'Check-in Ronda', value: counts.ronda_checkins ?? 0 },
              { label: 'Voting', value: counts.polls ?? 0 },
              { label: 'Inventaris', value: counts.inventory_assets ?? 0 },
            ].map((stat, idx) => (
              <div
                key={stat.label}
                style={{ ['--item-idx' as string]: idx }}
                className="rukunin-list-item rounded-xl border border-[#E5EEE9] bg-[#F8FBF9] p-2.5"
              >
                <p className="text-[11px] text-[#52605A]">{stat.label}</p>
                <p className="text-base font-bold text-[#173C35] tabular-nums">{stat.value}</p>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl bg-[#F2FAF6] border border-[#CFEBD9] px-3.5 py-2.5 text-xs text-[#174D38] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#2E7D5B] shrink-0" />
          <span>Data arsip otomatis terisolasi hanya untuk lingkungan RT aktif Anda dan cocok disimpan saat pergantian periode pengurus.</span>
        </div>
      </div>

      {/* Per-Module CSV Export */}
      <div className="rukunin-stagger-item rukunin-stagger-2 rukunin-card-info rounded-2xl border bg-white p-5 sm:p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#173C35]">Ekspor Tabel per Modul (CSV / Excel)</h3>
          <p className="text-xs text-[#52605A] mt-0.5">
            Unduh spreadsheet siap buka di Microsoft Excel atau Google Sheets untuk tiap modul.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {CSV_DATASETS.map((ds) => (
            <button
              key={ds.id}
              type="button"
              disabled={downloadingKey !== null}
              onClick={() => void handleDownload(ds.id)}
              className="rukunin-btn-outline min-h-[42px] px-3.5 text-xs justify-between disabled:opacity-60"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <FileSpreadsheet className="w-4 h-4 text-[#2E7D5B] shrink-0" />
                <span className="truncate">{ds.label}</span>
              </span>
              <Download className="w-3.5 h-3.5 text-[#52605A] shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
