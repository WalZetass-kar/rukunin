import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ImagePlus, Newspaper, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { uploadImageAndGetUrl } from '../lib/image.ts';
import { ConfirmDialog } from './UIPrimitives.tsx';

interface ManagedNewsItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string;
  content: string;
  coverImageUrl: string | null;
  galleryImageUrls?: string[];
  location: string | null;
  eventDate: string | null;
  isPublished: boolean;
  createdAt: string;
}

export const NewsManagerView: React.FC = () => {
  const [items, setItems] = useState<ManagedNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'editor'>('list');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Kegiatan Warga');
  const [eventDate, setEventDate] = useState('');
  const [location, setLocation] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ManagedNewsItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiJson<{ news: ManagedNewsItem[] }>('/api/v1/news/manage/list');
      setItems(res.news);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat berita RT.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('Kegiatan Warga');
    setEventDate('');
    setLocation('');
    setSummary('');
    setContent('');
    setPhotos([]);
  };

  const startEdit = (item: ManagedNewsItem) => {
    const merged: string[] = [];
    if (item.coverImageUrl) merged.push(item.coverImageUrl);
    for (const url of item.galleryImageUrls ?? []) {
      if (url && !merged.includes(url)) merged.push(url);
    }
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setEventDate(item.eventDate ?? '');
    setLocation(item.location ?? '');
    setSummary(item.summary);
    setContent(item.content);
    setPhotos(merged);
    setError(null);
    setNotice(null);
    setViewMode('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startCreate = () => {
    resetForm();
    setError(null);
    setNotice(null);
    setViewMode('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setError(null);
    try {
      const remainingSlots = Math.max(0, 6 - photos.length);
      if (remainingSlots === 0) {
        setError('Maksimal 6 foto per berita agar halaman tetap cepat dimuat.');
        return;
      }
      const selected = files.slice(0, remainingSlots);
      const uploadedUrls = await Promise.all(
        selected.map((file) => uploadImageAndGetUrl(file, { maxDim: 1024, quality: 0.8, folder: 'news' })),
      );
      setPhotos((prev) => [...prev, ...uploadedUrls].slice(0, 6));
      if (files.length > remainingSlots) {
        setNotice(`Hanya ${remainingSlots} foto tambahan yang disimpan (maksimal 6 foto).`);
      }
    } catch {
      setError('Gagal memproses salah satu gambar.');
    } finally {
      e.target.value = '';
    }
  };

  const setAsCover = (index: number) => {
    if (index === 0) return;
    setPhotos((prev) => {
      const target = prev[index];
      if (!target) return prev;
      return [target, ...prev.filter((_, i) => i !== index)];
    });
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    const coverImageUrl = photos[0] ?? null;
    const galleryImageUrls = photos.slice(1);
    try {
      if (editingId) {
        await apiJson(`/api/v1/news/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify({
            title,
            category,
            eventDate: eventDate || null,
            location: location || null,
            summary,
            content,
            coverImageUrl,
            galleryImageUrls,
            isPublished: true,
          }),
        });
        setNotice('Berita warga berhasil diperbarui.');
      } else {
        await apiJson('/api/v1/news', {
          method: 'POST',
          body: JSON.stringify({
            title,
            category,
            eventDate: eventDate || null,
            location: location || null,
            summary,
            content,
            coverImageUrl,
            galleryImageUrls,
            isPublished: true,
          }),
        });
        setNotice('Berita warga berhasil diterbitkan.');
      }
      resetForm();
      setViewMode('list');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan berita.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await apiJson(`/api/v1/news/${deleteTarget.id}`, { method: 'DELETE' });
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      setNotice('Berita berhasil dihapus.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus berita.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E8F1EE] flex items-center justify-center text-[#173C35] shrink-0">
            <Newspaper className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#173C35]">
              {viewMode === 'editor'
                ? editingId
                  ? 'Edit Berita Warga'
                  : 'Tulis Berita Kegiatan Baru'
                : 'Berita Kegiatan Warga'}
            </h1>
            <p className="text-xs text-[#52605A]">
              {viewMode === 'editor'
                ? 'Lengkapi judul, ringkasan, isi berita, dan unggah hingga 6 foto dokumentasi.'
                : 'Kelola berita dan dokumentasi kegiatan RT yang tampil di halaman depan warga.'}
            </p>
          </div>
        </div>
        {viewMode === 'list' ? (
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#173C35] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1f4f46] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Berita</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              resetForm();
              setViewMode('list');
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar</span>
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-[#FEF2F2] border border-[#DC2626]/30 px-4 py-3 text-sm text-[#991B1B]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#2E765D]/30 px-4 py-3 text-sm text-[#173C35]">
          {notice}
        </div>
      )}

      {viewMode === 'editor' ? (
        <form onSubmit={handleSubmit} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#173C35] flex items-center gap-2">
            {editingId ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {editingId ? 'Edit Berita Warga' : 'Tulis Berita Baru'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-[#64748B] hover:text-[#173C35]"
            >
              Batal Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Judul Berita</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Misal: Kerja Bakti Pembersihan Saluran Air"
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Kategori</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm bg-white"
            >
              <option value="Kegiatan Warga">Kegiatan Warga</option>
              <option value="Keamanan">Keamanan</option>
              <option value="Kesehatan">Kesehatan</option>
              <option value="Laporan Lingkungan">Laporan Lingkungan</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Tanggal / Waktu Kegiatan</label>
            <input
              type="text"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              placeholder="Misal: Minggu, 22 Des 2026"
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Lokasi</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Misal: Balai Warga RT 04"
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Ringkasan Singkat</label>
          <input
            type="text"
            required
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="1–2 kalimat ringkasan yang tampil di kartu depan"
            className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Isi Berita Lengkap</label>
          <textarea
            required
            rows={5}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Tulis detail kegiatan, hasil musyawarah, atau informasi untuk warga..."
            className="w-full p-3 rounded-lg border border-[#E2E8F0] text-sm"
          />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] text-xs font-semibold text-[#173C35] cursor-pointer hover:bg-[#E8F1EE]">
              <ImagePlus className="w-4 h-4" />
              <span>Unggah Foto ({photos.length}/6)</span>
              <input type="file" accept="image/*" multiple onChange={handleImageUpload} className="hidden" />
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setViewMode('list');
                }}
                className="px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-sm font-medium text-[#475569] hover:bg-[#F5F7F4]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-[#173C35] hover:bg-[#1f4f46] text-white text-sm font-semibold disabled:opacity-60"
              >
                {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Terbitkan Berita'}
              </button>
            </div>
          </div>

          {photos.length > 0 && (
            <div className="pt-2">
              <p className="text-xs font-medium text-[#52605A] mb-2">
                Preview Foto ({photos.length} terunggah · foto pertama menjadi sampul utama)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
                {photos.map((src, idx) => (
                  <div
                    key={`${idx}-${src.slice(0, 24)}`}
                    className={`relative group rounded-lg overflow-hidden border ${
                      idx === 0 ? 'border-[#2E765D] ring-2 ring-[#2E765D]/30' : 'border-[#E2E8F0]'
                    } bg-[#F5F7F4] aspect-video`}
                  >
                    <img src={src} alt={`Preview foto ${idx + 1}`} className="w-full h-full object-cover" />
                    {idx === 0 && (
                      <span className="absolute top-1 left-1 rounded bg-[#173C35]/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Sampul
                      </span>
                    )}
                    <div className="absolute top-1 right-1 flex items-center gap-1">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => setAsCover(idx)}
                          title="Jadikan foto sampul utama"
                          className="p-1 rounded bg-white/90 text-[#173C35] hover:bg-white shadow-sm"
                        >
                          <Star className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        title="Hapus foto ini"
                        className="p-1 rounded bg-[#DC2626] text-white hover:bg-[#b91c1c] shadow-sm"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </form>
      ) : (
      <div className="space-y-3">
        <h2 className="text-base font-bold text-[#173C35]">Daftar Berita ({items.length})</h2>
        {loading ? (
          <p className="text-sm text-[#52605A]">Memuat...</p>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 text-sm text-[#52605A]">
            Belum ada berita yang diterbitkan.
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#E2E8F0] bg-white p-4 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                {item.coverImageUrl && (
                  <img
                    src={item.coverImageUrl}
                    alt={item.title}
                    className="w-14 h-10 rounded-lg object-cover border border-[#E2E8F0] shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-[#2E765D]">
                    {item.category}
                    {(item.galleryImageUrls?.length ?? 0) > 0
                      ? ` · ${1 + (item.galleryImageUrls?.length ?? 0)} foto`
                      : ''}
                  </span>
                  <h3 className="text-sm font-bold text-[#202925] truncate">{item.title}</h3>
                  <p className="text-xs text-[#52605A] truncate">{item.summary}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(item)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4]"
                  title="Edit berita"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  className="p-2 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2]"
                  title="Hapus berita"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Berita Warga?"
        description={deleteTarget ? `Berita "${deleteTarget.title}" akan dihapus permanen dari portal warga.` : ''}
        confirmLabel="Ya, Hapus Berita"
        danger
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
