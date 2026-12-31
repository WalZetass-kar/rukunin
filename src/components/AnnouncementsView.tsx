import React, { useEffect, useState } from 'react';
import { ArrowLeft, Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { formatDateTimeId } from '../lib/format.ts';
import { AnnouncementsSkeleton } from './Skeletons.tsx';
import { ConfirmDialog, EmptyState, PaginationBar, usePagination } from './UIPrimitives.tsx';

interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  category: string;
  visibility: string;
  publishedAt: string;
}

export const AnnouncementsView: React.FC<{ role: string }> = ({ role }) => {
  const [list, setList] = useState<AnnouncementItem[]>([]);
  const {
    page: annPage,
    setPage: setAnnPage,
    totalPages: annTotalPages,
    totalItems: annTotalItems,
    pageItems: pagedAnnouncements,
  } = usePagination(list, 10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [editingItem, setEditingItem] = useState<AnnouncementItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementItem | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Kegiatan Warga');
  const [visibility, setVisibility] = useState('residents');
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);

  const canPublish = role === 'rt_chair' || role === 'treasurer';

  const openCreateModal = () => {
    setEditingItem(null);
    setTitle('');
    setCategory('Kegiatan Warga');
    setVisibility('residents');
    setBody('');
    setShowCreate(true);
  };

  const openEditModal = (item: AnnouncementItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setCategory(item.category);
    setVisibility(item.visibility);
    setBody(item.body);
    setShowCreate(true);
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<{ announcements: AnnouncementItem[] }>('/api/v1/announcements');
      setList(res.announcements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengumuman.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRequestCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmPublishOpen(true);
  };

  const executeCreate = async () => {
    setSaving(true);
    setError(null);
    try {
      if (editingItem) {
        await apiJson(`/api/v1/announcements/${editingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ title, category, visibility, body }),
        });
      } else {
        await apiJson('/api/v1/announcements', {
          method: 'POST',
          body: JSON.stringify({ title, category, visibility, body }),
        });
      }
      setConfirmPublishOpen(false);
      setShowCreate(false);
      setEditingItem(null);
      setTitle('');
      setBody('');
      await loadData();
    } catch (err) {
      setConfirmPublishOpen(false);
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.');
    } finally {
      setSaving(false);
    }
  };

  const executeDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await apiJson(`/api/v1/announcements/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pengumuman.');
    } finally {
      setDeleting(false);
    }
  };

  if (showCreate) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setEditingItem(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Daftar Pengumuman</span>
            </button>
            <div>
              <h1 className="text-lg font-bold text-[#173C35] tracking-tight">
                {editingItem ? 'Edit Pengumuman Lingkungan' : 'Terbitkan Pengumuman Baru'}
              </h1>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleRequestCreate} className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-3xl">
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Judul Pengumuman *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Jadwal Fogging Lingkungan"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
              >
                <option value="Kegiatan Warga">Kegiatan Warga</option>
                <option value="Keuangan">Keuangan</option>
                <option value="Kebersihan">Kebersihan</option>
                <option value="Keamanan">Keamanan</option>
                <option value="Umum">Umum</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Visibilitas</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
              >
                <option value="residents">Warga Terdaftar</option>
                <option value="public">Publik RT</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Isi Pengumuman *</label>
            <textarea
              required
              rows={6}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Tuliskan informasi lengkap dengan tanggal dan waktu yang jelas..."
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setEditingItem(null);
              }}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46]"
            >
              {editingItem ? 'Simpan Perubahan' : 'Terbitkan'}
            </button>
          </div>
        </form>

        <ConfirmDialog
          open={confirmPublishOpen}
          title={editingItem ? 'Simpan Perubahan Pengumuman?' : 'Terbitkan Pengumuman Baru?'}
          description={
            editingItem
              ? `Perubahan pada pengumuman "${title}" (${category}) akan langsung diperbarui.`
              : `Pengumuman "${title}" (${category}) akan langsung ditampilkan untuk ${visibility === 'public' ? 'Publik RT' : 'Warga Terdaftar'}.`
          }
          confirmLabel={editingItem ? 'Ya, Simpan Perubahan' : 'Ya, Terbitkan'}
          loading={saving}
          onConfirm={executeCreate}
          onCancel={() => setConfirmPublishOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">Pengumuman Lingkungan</h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Informasi resmi pengurus terkait kerja bakti, keamanan, kebersihan, dan laporan kas RT.
          </p>
        </div>
        {canPublish && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#173C35] px-4 py-2 text-sm font-medium text-white hover:bg-[#1f4f46] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Pengumuman</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {loading ? (
        <AnnouncementsSkeleton />
      ) : list.length === 0 ? (
        <EmptyState
          title="Belum ada pengumuman"
          description="Terbitkan pengumuman agar warga menerima kabar terbaru langsung di portal mereka."
          actionLabel={canPublish ? 'Buat Pengumuman Pertama' : undefined}
          onAction={canPublish ? openCreateModal : undefined}
        />
      ) : (
        <div className="space-y-4">
          {pagedAnnouncements.map((item) => (
            <article
              key={item.id}
              className="rukunin-card-interactive rukunin-card-info rukunin-motif-community rounded-2xl border bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                  <Megaphone className="w-3.5 h-3.5 text-[#2E765D]" />
                  <span className="font-medium text-[#2E765D]">{item.category}</span>
                  <span>·</span>
                  <span>{formatDateTimeId(item.publishedAt)}</span>
                  <span>·</span>
                  <span>{item.visibility === 'public' ? 'Publik RT' : 'Khusus Warga Terdaftar'}</span>
                </div>
                {canPublish && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DC2626]/30 px-2.5 py-1 text-xs font-medium text-[#DC2626] hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                )}
              </div>
              <h2 className="mt-2 text-base font-semibold text-[#1F2937]">{item.title}</h2>
              <p className="mt-2 text-sm text-[#475569] leading-relaxed whitespace-pre-line">{item.body}</p>
            </article>
          ))}
          <PaginationBar
            page={annPage}
            totalPages={annTotalPages}
            totalItems={annTotalItems}
            pageSize={10}
            itemLabel="pengumuman"
            onPageChange={setAnnPage}
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Pengumuman?"
        description={
          deleteTarget
            ? `Pengumuman "${deleteTarget.title}" akan dihapus secara permanen dari portal warga.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        danger
        loading={deleting}
        onConfirm={executeDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
