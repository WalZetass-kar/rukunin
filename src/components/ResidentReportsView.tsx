import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageSquareWarning,
  Plus,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { formatDateTimeId } from '../lib/format.ts';
import { uploadImageAndGetUrl } from '../lib/image.ts';
import { HouseLocationPicker, type LatLngPoint } from './HouseLocationPicker.tsx';
import { ConfirmDialog, EmptyState, FloatingToast, Modal, PaginationBar, StatusLabel, usePagination } from './UIPrimitives.tsx';

export interface ResidentReportItem {
  id: string;
  reporterUserId: string;
  reporterName: string;
  houseCode: string | null;
  category: string;
  title: string;
  description: string;
  photoUrl: string | null;
  locationNote: string | null;
  latitude: string | null;
  longitude: string | null;
  status: 'submitted' | 'in_progress' | 'resolved' | 'rejected';
  responseNote: string | null;
  resolutionPhotoUrl: string | null;
  handledByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

const CATEGORY_OPTIONS = [
  { value: 'infrastruktur', label: 'Infrastruktur & Lampu Jalan' },
  { value: 'kebersihan', label: 'Kebersihan & Drainase' },
  { value: 'keamanan', label: 'Keamanan Lingkungan' },
  { value: 'fasilitas_umum', label: 'Fasilitas Umum' },
  { value: 'lainnya', label: 'Lainnya' },
];

const CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  CATEGORY_OPTIONS.map((o) => [o.value, o.label]),
);

export const ResidentReportsView: React.FC<{
  role: string;
  currentUserId: string;
}> = ({ role, currentUserId }) => {
  const canManage = role === 'rt_chair' || role === 'staff';
  const [reports, setReports] = useState<ResidentReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'submitted' | 'in_progress' | 'resolved'>('all');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    category: 'infrastruktur',
    title: '',
    description: '',
    locationNote: '',
    photoUrl: '' as string,
  });
  const [pin, setPin] = useState<LatLngPoint | null>(null);

  const [handleTarget, setHandleTarget] = useState<ResidentReportItem | null>(null);
  const [handleForm, setHandleForm] = useState({
    status: 'in_progress' as 'submitted' | 'in_progress' | 'resolved' | 'rejected',
    responseNote: '',
    resolutionPhotoUrl: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<ResidentReportItem | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<{ reports: ResidentReportItem[] }>('/api/v1/reports-ticket');
      setReports(res.reports);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat laporan warga.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const stats = useMemo(() => {
    let submitted = 0;
    let inProgress = 0;
    let resolved = 0;
    for (const r of reports) {
      if (r.status === 'submitted') submitted += 1;
      else if (r.status === 'in_progress') inProgress += 1;
      else if (r.status === 'resolved') resolved += 1;
    }
    return { total: reports.length, submitted, inProgress, resolved };
  }, [reports]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q) ||
        (r.locationNote ?? '').toLowerCase().includes(q)
      );
    });
  }, [reports, search, statusFilter]);

  const {
    page: reportPage,
    setPage: setReportPage,
    totalPages: reportTotalPages,
    totalItems: reportTotalItems,
    pageItems: pagedReports,
  } = usePagination(filtered, 10);

  useEffect(() => {
    setReportPage(1);
  }, [search, statusFilter, setReportPage]);

  const handleUploadPhoto = async (file: File, target: 'report' | 'resolution') => {
    setUploadingPhoto(true);
    setError(null);
    try {
      const url = await uploadImageAndGetUrl(file, { folder: 'reports' });
      if (target === 'report') {
        setForm((prev) => ({ ...prev, photoUrl: url }));
      } else {
        setHandleForm((prev) => ({ ...prev, resolutionPhotoUrl: url }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah foto.');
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
      await apiJson('/api/v1/reports-ticket', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          photoUrl: form.photoUrl || null,
          latitude: pin?.latitude ?? null,
          longitude: pin?.longitude ?? null,
        }),
      });
      setCreateOpen(false);
      setForm({ category: 'infrastruktur', title: '', description: '', locationNote: '', photoUrl: '' });
      setPin(null);
      await loadReports();
      setNotice('Laporan warga berhasil dikirim dan diteruskan ke pengurus RT.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim laporan.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handleTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/reports-ticket/${handleTarget.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: handleForm.status,
          responseNote: handleForm.responseNote,
          resolutionPhotoUrl: handleForm.resolutionPhotoUrl || null,
        }),
      });
      setHandleTarget(null);
      await loadReports();
      setNotice('Status tindak lanjut laporan berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status laporan.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/v1/reports-ticket/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await loadReports();
      setNotice('Laporan dihapus.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus laporan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">Lapor Warga &amp; Pengaduan</h1>
          <p className="text-xs text-[#52605A] mt-0.5">
            Laporkan kerusakan lampu jalan, saluran air, sampah, atau keluhan lingkungan lengkap dengan foto &amp; titik peta.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="rukunin-btn-primary min-h-[40px] px-4 text-xs shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Buat Laporan</span>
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

      {/* Stat Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Laporan', value: stats.total, icon: MessageSquareWarning, tone: 'bg-[#E8F1EE] text-[#173C35]' },
          { label: 'Diterima', value: stats.submitted, icon: Clock, tone: 'bg-amber-100 text-[#B45309]' },
          { label: 'Sedang Diproses', value: stats.inProgress, icon: Wrench, tone: 'bg-blue-100 text-[#1D4ED8]' },
          { label: 'Selesai Ditangani', value: stats.resolved, icon: CheckCircle2, tone: 'bg-[#E8F1EE] text-[#2E765D]' },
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

      {/* Filter Bar */}
      <div className="rukunin-stagger-item rukunin-stagger-2 rukunin-toolbar p-3 flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul laporan, lokasi, atau pelapor..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#DCE6E1] text-xs bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'submitted', 'in_progress', 'resolved'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === st ? 'bg-[#173C35] text-white' : 'bg-[#EEF4F0] text-[#4C655D] hover:text-[#173C35]'
              }`}
            >
              {st === 'all' ? 'Semua' : st === 'submitted' ? 'Diterima' : st === 'in_progress' ? 'Diproses' : 'Selesai'}
            </button>
          ))}
        </div>
      </div>

      {/* Ticket Cards */}
      <div className="space-y-3">
        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-32 rounded-2xl border border-[#DCE6E1] bg-white animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={MessageSquareWarning}
            title="Belum ada laporan lingkungan"
            description="Jika ada lampu jalan padam, selokan tersumbat, atau masalah fasilitas RT, laporkan langsung di sini."
          />
        ) : (
          pagedReports.map((item, idx) => (
            <article
              key={item.id}
              style={{ ['--item-idx' as string]: idx }}
              className="rukunin-list-item rukunin-card-interactive rukunin-card-info rounded-2xl border bg-white p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#E8F1EE] text-[#173C35]">
                      {CATEGORY_LABELS[item.category] ?? item.category}
                    </span>
                    <StatusLabel
                      tone={
                        item.status === 'resolved'
                          ? 'success'
                          : item.status === 'in_progress'
                            ? 'info'
                            : item.status === 'rejected'
                              ? 'danger'
                              : 'warning'
                      }
                    >
                      {item.status === 'resolved'
                        ? 'Selesai'
                        : item.status === 'in_progress'
                          ? 'Diproses'
                          : item.status === 'rejected'
                            ? 'Ditolak'
                            : 'Diterima'}
                    </StatusLabel>
                  </div>
                  <h2 className="text-sm sm:text-base font-bold text-[#173C35] break-words">{item.title}</h2>
                  <p className="text-xs text-[#52605A] leading-relaxed break-words">{item.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => {
                        setHandleTarget(item);
                        setHandleForm({
                          status: item.status === 'submitted' ? 'in_progress' : item.status,
                          responseNote: item.responseNote || '',
                          resolutionPhotoUrl: item.resolutionPhotoUrl || '',
                        });
                      }}
                      className="rukunin-btn-primary min-h-[36px] px-3.5 text-xs"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>Tindak Lanjuti</span>
                    </button>
                  )}
                  {(canManage || (item.reporterUserId === currentUserId && item.status === 'submitted')) && (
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

              {/* Meta & Photos */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#52605A]">
                <span>
                  Pelapor: <strong className="text-[#173C35]">{item.reporterName}</strong>
                  {item.houseCode ? ` (${item.houseCode})` : ''}
                </span>
                <span>{formatDateTimeId(item.createdAt)}</span>
                {item.locationNote && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#2E765D]" />
                    <span>{item.locationNote}</span>
                  </span>
                )}
                {item.latitude && item.longitude && (
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${item.latitude}&mlon=${item.longitude}#map=18/${item.latitude}/${item.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#2E765D] hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Lihat Titik Peta</span>
                  </a>
                )}
              </div>

              {(item.photoUrl || item.resolutionPhotoUrl) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {item.photoUrl && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-[#52605A]">Foto Laporan Warga</p>
                      <div className="overflow-hidden rounded-xl border border-[#DCE6E1]">
                        <img
                          src={item.photoUrl}
                          alt={item.title}
                          className="rukunin-img-zoom w-full h-44 object-cover"
                        />
                      </div>
                    </div>
                  )}
                  {item.resolutionPhotoUrl && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-[#2E765D]">Foto Bukti Penanganan</p>
                      <div className="overflow-hidden rounded-xl border border-[#2E765D]/35">
                        <img
                          src={item.resolutionPhotoUrl}
                          alt="Bukti penanganan"
                          className="rukunin-img-zoom w-full h-44 object-cover"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {item.responseNote && (
                <div className="rounded-xl bg-[#F2FAF6] border border-[#CFEBD9] p-3 text-xs text-[#173C35] space-y-0.5">
                  <p className="font-bold text-[#2E765D]">
                    Tanggapan Pengurus{item.handledByName ? ` (${item.handledByName})` : ''}:
                  </p>
                  <p className="leading-relaxed break-words">{item.responseNote}</p>
                </div>
              )}
            </article>
          ))
        )}
      </div>

      <PaginationBar
        page={reportPage}
        totalPages={reportTotalPages}
        totalItems={reportTotalItems}
        pageSize={10}
        itemLabel="laporan"
        onPageChange={setReportPage}
      />

      {/* Modal Buat Laporan */}
      <Modal
        open={createOpen}
        title="Buat Laporan Lingkungan"
        subtitle="Sertakan foto dan titik lokasi agar pengurus RT lebih cepat menangani."
        onClose={() => setCreateOpen(false)}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Kategori</label>
            <select
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] bg-white text-sm"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Judul Laporan</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Contoh: Lampu PJU depan Gang Melati mati"
              className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Detail Kondisi</label>
            <textarea
              rows={3}
              required
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Jelaskan kondisi dan dampaknya bagi warga sekitar..."
              className="w-full p-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Patokan Lokasi (Opsional)</label>
              <input
                type="text"
                value={form.locationNote}
                onChange={(e) => setForm((p) => ({ ...p, locationNote: e.target.value }))}
                placeholder="Contoh: Dekat pos ronda Blok B"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Foto Bukti (Opsional)</label>
              <label className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] bg-[#F8FBF9] hover:bg-[#E8F1EE] cursor-pointer inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#173C35]">
                <Camera className="w-4 h-4 text-[#2E765D]" />
                <span>{uploadingPhoto ? 'Mengunggah...' : form.photoUrl ? 'Ganti Foto' : 'Pilih Foto'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadPhoto(f, 'report');
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {form.photoUrl && (
            <img
              src={form.photoUrl}
              alt="Preview laporan"
              className="w-full h-36 object-cover rounded-xl border border-[#DCE6E1]"
            />
          )}

          <div>
            <p className="text-xs font-semibold text-[#202925] mb-1">Titik Lokasi di Peta (Opsional)</p>
            <HouseLocationPicker
              latitude={pin?.latitude ?? null}
              longitude={pin?.longitude ?? null}
              onChange={setPin}
              title="Titik Lokasi Laporan (Opsional)"
              helperText="Klik peta atau geser pin ke titik masalah agar petugas RT langsung tahu lokasinya."
            />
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
              {busy ? 'Mengirim...' : 'Kirim Laporan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Tindak Lanjut Pengurus */}
      <Modal
        open={Boolean(handleTarget)}
        title="Tindak Lanjuti Laporan Warga"
        subtitle={handleTarget?.title}
        onClose={() => setHandleTarget(null)}
      >
        <form onSubmit={handleUpdateStatus} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Status Penanganan</label>
            <select
              value={handleForm.status}
              onChange={(e) =>
                setHandleForm((p) => ({
                  ...p,
                  status: e.target.value as 'submitted' | 'in_progress' | 'resolved' | 'rejected',
                }))
              }
              className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] bg-white text-sm"
            >
              <option value="submitted">Diterima</option>
              <option value="in_progress">Sedang Diproses</option>
              <option value="resolved">Selesai Ditangani</option>
              <option value="rejected">Ditolak</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Catatan Penanganan</label>
            <textarea
              rows={3}
              value={handleForm.responseNote}
              onChange={(e) => setHandleForm((p) => ({ ...p, responseNote: e.target.value }))}
              placeholder="Contoh: Teknisi RT sudah mengganti bohlam LED 30W sore ini."
              className="w-full p-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Foto Bukti Selesai (Opsional)</label>
            <label className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] bg-[#F8FBF9] hover:bg-[#E8F1EE] cursor-pointer inline-flex items-center justify-center gap-2 text-xs font-semibold text-[#173C35]">
              <Camera className="w-4 h-4 text-[#2E765D]" />
              <span>
                {uploadingPhoto
                  ? 'Mengunggah...'
                  : handleForm.resolutionPhotoUrl
                    ? 'Ganti Foto Bukti'
                    : 'Unggah Foto Bukti Penanganan'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleUploadPhoto(f, 'resolution');
                  e.target.value = '';
                }}
              />
            </label>
            {handleForm.resolutionPhotoUrl && (
              <img
                src={handleForm.resolutionPhotoUrl}
                alt="Preview bukti penanganan"
                className="mt-2 w-full h-32 object-cover rounded-xl border border-[#DCE6E1]"
              />
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setHandleTarget(null)}
              className="rukunin-btn-outline min-h-[40px] px-4 text-xs"
            >
              Batal
            </button>
            <button type="submit" disabled={busy || uploadingPhoto} className="rukunin-btn-primary min-h-[40px] px-5 text-xs">
              {busy ? 'Menyimpan...' : 'Simpan Progres'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Laporan?"
        description={`Laporan "${deleteTarget?.title ?? ''}" akan dihapus permanen.`}
        confirmLabel="Ya, Hapus"
        danger
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
