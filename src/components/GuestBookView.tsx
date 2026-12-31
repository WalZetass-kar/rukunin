import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Car,
  CheckCircle2,
  Clock,
  LogOut,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { formatDateId, formatDateTimeId } from '../lib/format.ts';
import { uploadImageAndGetUrl } from '../lib/image.ts';
import { ConfirmDialog, EmptyState, FloatingToast, Modal, PaginationBar, StatusLabel, usePagination } from './UIPrimitives.tsx';

export interface GuestLogItem {
  id: string;
  reportedByUserId: string;
  reportedByName: string;
  houseCode: string;
  guestName: string;
  guestIdNumber: string | null;
  guestPhone: string | null;
  guestCount: number;
  visitType: string;
  purpose: string;
  idPhotoUrl: string | null;
  vehiclePlate: string | null;
  checkInAt: string;
  expectedCheckOutAt: string | null;
  checkedOutAt: string | null;
  status: 'active' | 'checked_out';
}

const VISIT_TYPE_LABELS: Record<string, string> = {
  menginap: 'Tamu Menginap (1×24 Jam)',
  tukang: 'Tukang / Pekerja',
  penyewa: 'Penyewa / Kos Baru',
  kunjungan_keluarga: 'Kunjungan Keluarga',
  lainnya: 'Lainnya',
};

export const GuestBookView: React.FC<{
  role: string;
  currentUserId: string;
  defaultHouseCode?: string | null;
}> = ({ role, currentUserId, defaultHouseCode }) => {
  const canManage = role === 'rt_chair' || role === 'staff';
  const [guests, setGuests] = useState<GuestLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'checked_out'>('all');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    guestName: '',
    houseCode: defaultHouseCode || '',
    visitType: 'menginap',
    guestCount: 1,
    guestIdNumber: '',
    guestPhone: '',
    vehiclePlate: '',
    purpose: '',
    expectedCheckOutAt: '',
    idPhotoUrl: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<GuestLogItem | null>(null);

  const loadGuests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<{ guests: GuestLogItem[] }>('/api/v1/guests');
      setGuests(res.guests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat buku tamu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGuests();
  }, [loadGuests]);

  const stats = useMemo(() => {
    const active = guests.filter((g) => g.status === 'active');
    const activePeople = active.reduce((sum, g) => sum + (g.guestCount || 1), 0);
    return {
      activeCount: active.length,
      activePeople,
      checkedOut: guests.length - active.length,
      total: guests.length,
    };
  }, [guests]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return guests.filter((g) => {
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      if (!q) return true;
      return (
        g.guestName.toLowerCase().includes(q) ||
        g.houseCode.toLowerCase().includes(q) ||
        g.reportedByName.toLowerCase().includes(q) ||
        g.purpose.toLowerCase().includes(q) ||
        (g.vehiclePlate ?? '').toLowerCase().includes(q)
      );
    });
  }, [guests, search, statusFilter]);

  const {
    page: guestPage,
    setPage: setGuestPage,
    totalPages: guestTotalPages,
    totalItems: guestTotalItems,
    pageItems: pagedGuests,
  } = usePagination(filtered, 10);

  useEffect(() => {
    setGuestPage(1);
  }, [search, statusFilter, setGuestPage]);

  const handleUploadIdPhoto = async (file: File) => {
    setUploadingPhoto(true);
    setError(null);
    try {
      const url = await uploadImageAndGetUrl(file, { folder: 'guests' });
      setForm((p) => ({ ...p, idPhotoUrl: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah foto identitas.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson('/api/v1/guests', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          idPhotoUrl: form.idPhotoUrl || null,
          expectedCheckOutAt: form.expectedCheckOutAt || null,
        }),
      });
      setCreateOpen(false);
      setForm({
        guestName: '',
        houseCode: defaultHouseCode || '',
        visitType: 'menginap',
        guestCount: 1,
        guestIdNumber: '',
        guestPhone: '',
        vehiclePlate: '',
        purpose: '',
        expectedCheckOutAt: '',
        idPhotoUrl: '',
      });
      await loadGuests();
      setNotice('Laporan tamu 1×24 jam berhasil dicatat di Buku Tamu RT.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat laporan tamu.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckout = async (item: GuestLogItem) => {
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/v1/guests/${item.id}/checkout`, { method: 'PATCH' });
      await loadGuests();
      setNotice(`Tamu ${item.guestName} telah ditandai pulang (check-out).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status tamu.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/v1/guests/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await loadGuests();
      setNotice('Catatan tamu dihapus.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus catatan tamu.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">Buku Tamu &amp; Lapor Tamu 1×24 Jam</h1>
          <p className="text-xs text-[#52605A] mt-0.5">
            Catat tamu menginap, tukang, atau penyewa baru untuk mendukung keamanan lingkungan &amp; petugas ronda.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm((p) => ({ ...p, houseCode: p.houseCode || defaultHouseCode || '' }));
            setCreateOpen(true);
          }}
          className="rukunin-btn-primary min-h-[40px] px-4 text-xs shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Lapor Tamu Baru</span>
        </button>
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
          { label: 'Laporan Aktif', value: stats.activeCount, icon: UserCheck, tone: 'bg-[#E8F1EE] text-[#2E765D]' },
          { label: 'Total Orang Aktif', value: stats.activePeople, icon: Users, tone: 'bg-[#E8F1EE] text-[#173C35]' },
          { label: 'Sudah Check-out', value: stats.checkedOut, icon: CheckCircle2, tone: 'bg-slate-100 text-[#52605A]' },
          { label: 'Total Riwayat', value: stats.total, icon: Clock, tone: 'bg-amber-100 text-[#B45309]' },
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

      <div className="rukunin-stagger-item rukunin-stagger-2 rukunin-toolbar p-3 flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama tamu, blok rumah, plat nomor, atau pelapor..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#DCE6E1] text-xs bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'active', 'checked_out'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === st ? 'bg-[#173C35] text-white' : 'bg-[#EEF4F0] text-[#4C655D] hover:text-[#173C35]'
              }`}
            >
              {st === 'all' ? 'Semua' : st === 'active' ? 'Sedang Berkunjung' : 'Sudah Pulang'}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-24 rounded-2xl border border-[#DCE6E1] bg-white animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={UserCheck}
            title="Belum ada catatan tamu"
            description="Klik Lapor Tamu Baru untuk mendaftarkan tamu menginap, pekerja/tukang, atau penyewa baru di rumah Anda."
          />
        ) : (
          pagedGuests.map((item, idx) => (
            <div
              key={item.id}
              style={{ ['--item-idx' as string]: idx }}
              className="rukunin-list-item rukunin-card-interactive rukunin-card-info rounded-2xl border bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                {item.idPhotoUrl && (
                  <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#DCE6E1] shrink-0">
                    <img
                      src={item.idPhotoUrl}
                      alt={item.guestName}
                      className="rukunin-img-zoom w-full h-full object-cover"
                    />
                  </div>
                )}
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#173C35]">{item.guestName}</span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#E8F1EE] text-[#173C35]">
                      Rumah {item.houseCode}
                    </span>
                    <StatusLabel tone={item.status === 'active' ? 'success' : 'neutral'}>
                      {item.status === 'active' ? 'Sedang Berkunjung' : 'Sudah Pulang'}
                    </StatusLabel>
                  </div>
                  <p className="text-xs text-[#202925]">
                    {VISIT_TYPE_LABELS[item.visitType] ?? item.visitType} · <strong>{item.guestCount} orang</strong>
                    {item.vehiclePlate && (
                      <span className="inline-flex items-center gap-1 ml-2 font-mono font-semibold text-[#2E765D]">
                        <Car className="w-3 h-3" />
                        {item.vehiclePlate}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#52605A] break-words">Keperluan: {item.purpose}</p>
                  <p className="text-[11px] text-[#64748B]">
                    Dilaporkan {item.reportedByName} · Masuk {formatDateTimeId(item.checkInAt)}
                    {item.expectedCheckOutAt ? ` · Estimasi pulang ${formatDateId(item.expectedCheckOutAt)}` : ''}
                    {item.checkedOutAt ? ` · Pulang ${formatDateTimeId(item.checkedOutAt)}` : ''}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.status === 'active' && (canManage || item.reportedByUserId === currentUserId) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCheckout(item)}
                    className="rukunin-btn-secondary min-h-[36px] px-3.5 text-xs"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Tandai Pulang</span>
                  </button>
                )}
                {(canManage || item.reportedByUserId === currentUserId) && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="inline-flex items-center justify-center min-h-[36px] px-2.5 rounded-xl border border-[#DCE6E1] text-[#64748B] hover:text-[#DC2626]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <PaginationBar
        page={guestPage}
        totalPages={guestTotalPages}
        totalItems={guestTotalItems}
        pageSize={10}
        itemLabel="catatan tamu"
        onPageChange={setGuestPage}
      />

      {/* Modal Lapor Tamu */}
      <Modal
        open={createOpen}
        title="Lapor Tamu 1×24 Jam"
        subtitle="Catat identitas dasar tamu agar pengurus RT dan petugas ronda memiliki data keamanan terkini."
        onClose={() => setCreateOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Nama Tamu</label>
              <input
                type="text"
                required
                value={form.guestName}
                onChange={(e) => setForm((p) => ({ ...p, guestName: e.target.value }))}
                placeholder="Nama lengkap tamu"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Rumah Tujuan (Blok/No)</label>
              <input
                type="text"
                required
                value={form.houseCode}
                onChange={(e) => setForm((p) => ({ ...p, houseCode: e.target.value }))}
                placeholder="Contoh: B-02"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Jenis Kunjungan</label>
              <select
                value={form.visitType}
                onChange={(e) => setForm((p) => ({ ...p, visitType: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] bg-white text-sm"
              >
                {Object.entries(VISIT_TYPE_LABELS).map(([val, lbl]) => (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Jumlah Orang</label>
              <input
                type="number"
                min={1}
                max={50}
                value={form.guestCount}
                onChange={(e) => setForm((p) => ({ ...p, guestCount: Number(e.target.value) || 1 }))}
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Plat Kendaraan (Opsional)</label>
              <input
                type="text"
                value={form.vehiclePlate}
                onChange={(e) => setForm((p) => ({ ...p, vehiclePlate: e.target.value.toUpperCase() }))}
                placeholder="Contoh: B 1234 XYZ"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Estimasi Pulang (Opsional)</label>
              <input
                type="date"
                value={form.expectedCheckOutAt}
                onChange={(e) => setForm((p) => ({ ...p, expectedCheckOutAt: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Keperluan / Keterangan</label>
            <textarea
              rows={2}
              required
              value={form.purpose}
              onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))}
              placeholder="Contoh: Keluarga dari luar kota menginap 3 hari / renovasi pagar"
              className="w-full p-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Foto Identitas / KTP (Opsional)</label>
            <label className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] bg-[#F8FBF9] hover:bg-[#E8F1EE] cursor-pointer inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#173C35]">
              <Camera className="w-4 h-4 text-[#2E765D]" />
              <span>{uploadingPhoto ? 'Mengunggah...' : form.idPhotoUrl ? 'Ganti Foto Identitas' : 'Unggah Foto Identitas'}</span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadIdPhoto(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rukunin-btn-outline min-h-[40px] px-4 text-xs"
            >
              Batal
            </button>
            <button type="submit" disabled={busy || uploadingPhoto} className="rukunin-btn-primary min-h-[40px] px-5 text-xs">
              {busy ? 'Menyimpan...' : 'Simpan Laporan Tamu'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Catatan Tamu?"
        description={`Data kunjungan atas nama ${deleteTarget?.guestName ?? ''} akan dihapus permanen.`}
        confirmLabel="Ya, Hapus"
        danger
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
