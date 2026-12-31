import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  ClipboardList,
  Package,
  Plus,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { formatDateTimeId } from '../lib/format.ts';
import { ConfirmDialog, EmptyState, FloatingToast, Modal, PaginationBar, StatusLabel, usePagination } from './UIPrimitives.tsx';

export interface InventoryAssetItem {
  id: string;
  name: string;
  category: string;
  totalQty: number;
  availableQty: number;
  condition: string;
  storageLocation: string | null;
  notes: string | null;
}

export interface InventoryLoanItem {
  id: string;
  assetId: string;
  assetName: string;
  borrowerName: string;
  houseCode: string | null;
  qty: number;
  purpose: string;
  neededDate: string | null;
  dueReturnDate: string | null;
  status: 'requested' | 'borrowed' | 'returned' | 'rejected';
  approvedByName: string | null;
  returnedAt: string | null;
  returnCondition: string | null;
  createdAt: string;
}

const CONDITION_LABELS: Record<string, string> = {
  baik: 'Baik',
  perlu_perawatan: 'Perlu Perawatan',
  rusak: 'Rusak',
};

export const InventoryView: React.FC<{
  role: string;
  defaultHouseCode?: string | null;
}> = ({ role, defaultHouseCode }) => {
  const canManage = role === 'rt_chair' || role === 'treasurer' || role === 'staff';
  const [assets, setAssets] = useState<InventoryAssetItem[]>([]);
  const [loans, setLoans] = useState<InventoryLoanItem[]>([]);
  const {
    page: assetPage,
    setPage: setAssetPage,
    totalPages: assetTotalPages,
    totalItems: assetTotalItems,
    pageItems: pagedAssets,
  } = usePagination(assets, 10);
  const {
    page: loanPage,
    setPage: setLoanPage,
    totalPages: loanTotalPages,
    totalItems: loanTotalItems,
    pageItems: pagedLoans,
  } = usePagination(loans, 10);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [subTab, setSubTab] = useState<'assets' | 'loans'>('assets');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [assetForm, setAssetForm] = useState({
    name: '',
    category: 'Acara & Hajatan',
    totalQty: 1,
    condition: 'baik',
    storageLocation: 'Gudang Balai Warga',
    notes: '',
  });

  const [borrowTarget, setBorrowTarget] = useState<InventoryAssetItem | null>(null);
  const [loanForm, setLoanForm] = useState({
    qty: 1,
    houseCode: defaultHouseCode || '',
    purpose: '',
    neededDate: '',
    dueReturnDate: '',
  });

  const [deleteAssetTarget, setDeleteAssetTarget] = useState<InventoryAssetItem | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<{ assets: InventoryAssetItem[]; loans: InventoryLoanItem[] }>('/api/v1/inventory');
      setAssets(res.assets);
      setLoans(res.loans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat inventaris RT.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const totalUnits = assets.reduce((s, a) => s + a.totalQty, 0);
    const availableUnits = assets.reduce((s, a) => s + a.availableQty, 0);
    const activeLoans = loans.filter((l) => l.status === 'borrowed').length;
    const pendingLoans = loans.filter((l) => l.status === 'requested').length;
    return { items: assets.length, totalUnits, availableUnits, activeLoans, pendingLoans };
  }, [assets, loans]);

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson('/api/v1/inventory/assets', {
        method: 'POST',
        body: JSON.stringify(assetForm),
      });
      setAssetModalOpen(false);
      setAssetForm({
        name: '',
        category: 'Acara & Hajatan',
        totalQty: 1,
        condition: 'baik',
        storageLocation: 'Gudang Balai Warga',
        notes: '',
      });
      await loadData();
      setNotice('Barang inventaris RT berhasil ditambahkan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah barang.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!borrowTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson('/api/v1/inventory/loans', {
        method: 'POST',
        body: JSON.stringify({
          assetId: borrowTarget.id,
          ...loanForm,
        }),
      });
      setBorrowTarget(null);
      setLoanForm({ qty: 1, houseCode: defaultHouseCode || '', purpose: '', neededDate: '', dueReturnDate: '' });
      await loadData();
      setSubTab('loans');
      setNotice('Pengajuan peminjaman aset berhasil dikirim ke pengurus RT.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengajukan peminjaman.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoanAction = async (loanId: string, action: 'approve' | 'return' | 'reject') => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/inventory/loans/${loanId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      await loadData();
      setNotice(
        action === 'approve'
          ? 'Peminjaman disetujui & stok tersedia otomatis diperbarui.'
          : action === 'return'
            ? 'Pengembalian barang dicatat & stok kembali tersedia.'
            : 'Pengajuan peminjaman ditolak.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status peminjaman.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAsset = async () => {
    if (!deleteAssetTarget) return;
    setBusy(true);
    try {
      await apiJson(`/api/v1/inventory/assets/${deleteAssetTarget.id}`, { method: 'DELETE' });
      setDeleteAssetTarget(null);
      await loadData();
      setNotice('Barang inventaris dihapus.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus barang.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">Inventaris &amp; Peminjaman Aset RT</h1>
          <p className="text-xs text-[#52605A] mt-0.5">
            Daftar barang milik lingkungan (tenda, kursi, sound system, peralatan kerja bakti) dan catatan peminjaman warga.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setAssetModalOpen(true)}
            className="rukunin-btn-primary min-h-[40px] px-4 text-xs shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tambah Barang Aset</span>
          </button>
        )}
      </div>

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#991B1B] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs font-bold underline shrink-0">
            Tutup
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Jenis Aset', value: stats.items, icon: Package, tone: 'bg-[#E8F1EE] text-[#173C35]' },
          { label: 'Unit Tersedia', value: `${stats.availableUnits}/${stats.totalUnits}`, icon: CheckCircle2, tone: 'bg-[#E8F1EE] text-[#2E765D]' },
          { label: 'Sedang Dipinjam', value: stats.activeLoans, icon: ArrowLeftRight, tone: 'bg-blue-100 text-[#1D4ED8]' },
          { label: 'Menunggu ACC', value: stats.pendingLoans, icon: ClipboardList, tone: 'bg-amber-100 text-[#B45309]' },
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              style={{ ['--item-idx' as string]: idx }}
              className="rukunin-list-item rukunin-card-interactive rukunin-card-stat rounded-2xl border bg-white p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#52605A] truncate">{item.label}</p>
                <p className="text-xl font-bold text-[#173C35] tabular-nums mt-0.5">{item.value}</p>
              </div>
              <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${item.tone}`}>
                <Icon className="w-4 h-4" />
              </span>
            </div>
          );
        })}
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex p-1 rounded-xl bg-[#E8F1EE] border border-[#CFEBD9] gap-1">
        <button
          type="button"
          onClick={() => setSubTab('assets')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            subTab === 'assets' ? 'bg-[#0E3B2E] text-white' : 'text-[#174D38] hover:text-[#071D16]'
          }`}
        >
          Daftar Aset RT ({assets.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('loans')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            subTab === 'loans' ? 'bg-[#0E3B2E] text-white' : 'text-[#174D38] hover:text-[#071D16]'
          }`}
        >
          Peminjaman ({loans.length})
        </button>
      </div>

      {loading ? (
        <div className="h-44 rounded-2xl border border-[#DCE6E1] bg-white animate-pulse" />
      ) : subTab === 'assets' ? (
        assets.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Belum ada barang inventaris RT"
            description="Tambahkan daftar tenda, kursi, sound system, gerobak, atau peralatan RT lainnya."
          />
        ) : (
          <div key="inv-assets" className="rukunin-panel-swap space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {pagedAssets.map((asset, idx) => (
              <div
                key={asset.id}
                style={{ ['--item-idx' as string]: idx }}
                className="rukunin-list-item rukunin-card-interactive rukunin-card-info rounded-2xl border bg-white p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-[#2E765D]">{asset.category}</span>
                      <h2 className="text-base font-bold text-[#173C35]">{asset.name}</h2>
                    </div>
                    <StatusLabel tone={asset.availableQty > 0 ? 'success' : 'warning'}>
                      {asset.availableQty > 0 ? `${asset.availableQty} tersedia` : 'Habis dipinjam'}
                    </StatusLabel>
                  </div>

                  <p className="text-xs text-[#52605A]">
                    Total: <strong className="text-[#173C35]">{asset.totalQty} unit</strong> · Kondisi:{' '}
                    <strong className="text-[#173C35]">{CONDITION_LABELS[asset.condition] ?? asset.condition}</strong>
                  </p>
                  {asset.storageLocation && (
                    <p className="text-xs text-[#52605A]">Lokasi simpan: {asset.storageLocation}</p>
                  )}
                  {asset.notes && <p className="text-xs text-[#64748B]">{asset.notes}</p>}
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E5EEE9]">
                  <button
                    type="button"
                    disabled={asset.availableQty <= 0}
                    onClick={() => {
                      setBorrowTarget(asset);
                      setLoanForm({
                        qty: 1,
                        houseCode: defaultHouseCode || '',
                        purpose: '',
                        neededDate: '',
                        dueReturnDate: '',
                      });
                    }}
                    className="rukunin-btn-primary flex-1 min-h-[36px] px-3 text-xs disabled:opacity-50"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Ajukan Pinjam</span>
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setDeleteAssetTarget(asset)}
                      className="inline-flex items-center justify-center min-h-[36px] px-2.5 rounded-xl border border-[#DCE6E1] text-[#64748B] hover:text-[#DC2626]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            </div>
            <PaginationBar
              page={assetPage}
              totalPages={assetTotalPages}
              totalItems={assetTotalItems}
              pageSize={10}
              itemLabel="barang inventaris"
              onPageChange={setAssetPage}
            />
          </div>
        )
      ) : loans.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="Belum ada riwayat peminjaman"
          description="Peminjaman barang inventaris RT oleh warga akan tercatat rapi di sini."
        />
      ) : (
        <div key="inv-loans" className="rukunin-panel-swap space-y-3">
          {pagedLoans.map((loan, idx) => (
            <div
              key={loan.id}
              style={{ ['--item-idx' as string]: idx }}
              className="rukunin-list-item rukunin-card-interactive rukunin-card-info rounded-2xl border bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#173C35]">
                    {loan.assetName} ({loan.qty} unit)
                  </span>
                  <StatusLabel
                    tone={
                      loan.status === 'returned'
                        ? 'success'
                        : loan.status === 'borrowed'
                          ? 'info'
                          : loan.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                    }
                  >
                    {loan.status === 'returned'
                      ? 'Dikembalikan'
                      : loan.status === 'borrowed'
                        ? 'Sedang Dipinjam'
                        : loan.status === 'rejected'
                          ? 'Ditolak'
                          : 'Menunggu ACC'}
                  </StatusLabel>
                </div>
                <p className="text-xs text-[#202925]">
                  Peminjam: <strong>{loan.borrowerName}</strong>
                  {loan.houseCode ? ` · Rumah ${loan.houseCode}` : ''}
                </p>
                <p className="text-xs text-[#52605A]">Keperluan: {loan.purpose}</p>
                <p className="text-[11px] text-[#64748B]">
                  Diajukan {formatDateTimeId(loan.createdAt)}
                  {loan.neededDate ? ` · Pakai: ${loan.neededDate}` : ''}
                  {loan.dueReturnDate ? ` · Kembali: ${loan.dueReturnDate}` : ''}
                  {loan.returnedAt ? ` · Dikembalikan ${formatDateTimeId(loan.returnedAt)}` : ''}
                </p>
              </div>

              {canManage && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {loan.status === 'requested' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleLoanAction(loan.id, 'approve')}
                        className="rukunin-btn-primary min-h-[36px] px-3.5 text-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Setujui &amp; Serahkan</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleLoanAction(loan.id, 'reject')}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl border border-[#DC2626]/35 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tolak</span>
                      </button>
                    </>
                  )}
                  {loan.status === 'borrowed' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleLoanAction(loan.id, 'return')}
                      className="rukunin-btn-secondary min-h-[36px] px-3.5 text-xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Catat Pengembalian</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          <PaginationBar
            page={loanPage}
            totalPages={loanTotalPages}
            totalItems={loanTotalItems}
            pageSize={10}
            itemLabel="riwayat peminjaman"
            onPageChange={setLoanPage}
          />
        </div>
      )}

      {/* Modal Tambah Barang */}
      <Modal
        open={assetModalOpen}
        title="Tambah Barang Inventaris RT"
        onClose={() => setAssetModalOpen(false)}
      >
        <form onSubmit={handleCreateAsset} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Nama Barang</label>
            <input
              type="text"
              required
              value={assetForm.name}
              onChange={(e) => setAssetForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Contoh: Kursi Plastik RT / Tenda 4x6m / Sound System"
              className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Kategori</label>
              <input
                type="text"
                value={assetForm.category}
                onChange={(e) => setAssetForm((p) => ({ ...p, category: e.target.value }))}
                placeholder="Acara / Kebersihan / Keamanan"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Jumlah Unit</label>
              <input
                type="number"
                min={1}
                value={assetForm.totalQty}
                onChange={(e) => setAssetForm((p) => ({ ...p, totalQty: Number(e.target.value) || 1 }))}
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Kondisi</label>
              <select
                value={assetForm.condition}
                onChange={(e) => setAssetForm((p) => ({ ...p, condition: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] bg-white text-sm"
              >
                <option value="baik">Baik</option>
                <option value="perlu_perawatan">Perlu Perawatan</option>
                <option value="rusak">Rusak</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Lokasi Penyimpanan</label>
              <input
                type="text"
                value={assetForm.storageLocation}
                onChange={(e) => setAssetForm((p) => ({ ...p, storageLocation: e.target.value }))}
                placeholder="Gudang Balai Warga"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAssetModalOpen(false)}
              className="rukunin-btn-outline min-h-[40px] px-4 text-xs"
            >
              Batal
            </button>
            <button type="submit" disabled={busy} className="rukunin-btn-primary min-h-[40px] px-5 text-xs">
              {busy ? 'Menyimpan...' : 'Simpan Aset'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Ajukan Pinjam */}
      <Modal
        open={Boolean(borrowTarget)}
        title={`Pinjam ${borrowTarget?.name ?? ''}`}
        subtitle={`Stok tersedia: ${borrowTarget?.availableQty ?? 0} unit`}
        onClose={() => setBorrowTarget(null)}
      >
        <form onSubmit={handleCreateLoan} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Jumlah Dipinjam</label>
              <input
                type="number"
                min={1}
                max={borrowTarget?.availableQty ?? 1}
                required
                value={loanForm.qty}
                onChange={(e) => setLoanForm((p) => ({ ...p, qty: Number(e.target.value) || 1 }))}
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Blok / Rumah</label>
              <input
                type="text"
                value={loanForm.houseCode}
                onChange={(e) => setLoanForm((p) => ({ ...p, houseCode: e.target.value }))}
                placeholder="Contoh: A-03"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Tanggal Dipakai</label>
              <input
                type="date"
                value={loanForm.neededDate}
                onChange={(e) => setLoanForm((p) => ({ ...p, neededDate: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Rencana Kembali</label>
              <input
                type="date"
                value={loanForm.dueReturnDate}
                onChange={(e) => setLoanForm((p) => ({ ...p, dueReturnDate: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Keperluan Peminjaman</label>
            <textarea
              rows={2}
              required
              value={loanForm.purpose}
              onChange={(e) => setLoanForm((p) => ({ ...p, purpose: e.target.value }))}
              placeholder="Contoh: Acara pengajian keluarga di rumah"
              className="w-full p-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setBorrowTarget(null)}
              className="rukunin-btn-outline min-h-[40px] px-4 text-xs"
            >
              Batal
            </button>
            <button type="submit" disabled={busy} className="rukunin-btn-primary min-h-[40px] px-5 text-xs">
              {busy ? 'Mengirim...' : 'Kirim Pengajuan'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteAssetTarget)}
        title="Hapus Barang Inventaris?"
        description={`"${deleteAssetTarget?.name ?? ''}" beserta riwayat peminjamannya akan dihapus.`}
        confirmLabel="Ya, Hapus"
        danger
        loading={busy}
        onConfirm={handleDeleteAsset}
        onCancel={() => setDeleteAssetTarget(null)}
      />
    </div>
  );
};
