import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  Image as ImageIcon,
  Link2,
  Megaphone,
  RotateCcw,
  Save,
  Smartphone,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiJson, getActiveAuthToken } from '../lib/firebase.ts';
import { formatDateTimeId } from '../lib/format.ts';
import { ConfirmDialog, FloatingToast } from './UIPrimitives.tsx';

export interface AndroidMockupScreenConfig {
  imageUrl: string;
  label: string;
  caption: string;
}

const DEFAULT_MOCKUP_SLOTS: AndroidMockupScreenConfig[] = [
  {
    imageUrl: '/assets/app-mockups/screen-1-peta.jpg',
    label: 'Peta Rumah Warga',
    caption: 'Cari nama, NIK, atau blok dan lihat pin lokasi rumah per RT.',
  },
  {
    imageUrl: '/assets/app-mockups/screen-2-beranda.jpg',
    label: 'Beranda & Kas RT',
    caption: 'Pantau kas lingkungan, pemasukan, pengeluaran, dan menu cepat.',
  },
  {
    imageUrl: '/assets/app-mockups/screen-3-siaga.jpg',
    label: 'RuangRT Siaga',
    caption: 'Walkie-Talkie Push-to-Talk dan tombol SOS darurat real-time.',
  },
];

const MOCKUP_SLOT_TITLES = ['HP 1 · Kiri', 'HP 2 · Tengah (Utama)', 'HP 3 · Kanan'] as const;

async function fileToOptimizedImageDataUrl(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  // If already a small JPEG/PNG/WebP (< 900KB), keep original sharp quality
  if (file.size <= 900 * 1024 && /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(rawDataUrl)) {
    return rawDataUrl;
  }

  // Otherwise scale cleanly to max 1080px width JPEG so mobile screenshots stay crisp & under 2MB
  return await new Promise<string>((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const maxWidth = 1080;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas browser tidak tersedia untuk memproses gambar.'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => reject(new Error('File bukan gambar yang valid (gunakan PNG, JPG, atau WebP).'));
    img.src = rawDataUrl;
  });
}

export interface AndroidAppConfigState {
  appName: string;
  versionName: string;
  versionCode: number;
  minAndroidVersion: string;
  releaseNotes: string;
  externalDownloadUrl: string | null;
  apkFileName: string | null;
  apkOriginalName: string | null;
  apkSizeBytes: number | null;
  apkSha256: string | null;
  apkUploadedAt: string | null;
  downloadCount: number;
  mockupScreens?: AndroidMockupScreenConfig[];
  popupEnabled: boolean;
  popupBadge: string;
  popupTitle: string;
  popupMessage: string;
  popupCtaLabel: string;
  popupSecondaryLabel: string;
  popupDelaySeconds: number;
  popupPosition: 'modal' | 'bottom_right';
  showOnlyOnMobile: boolean;
  updatedAt: string;
}

interface AdminAndroidAppResponse {
  config: AndroidAppConfigState;
  fileExists: boolean;
  publicApp: {
    hasApk: boolean;
    downloadUrl: string | null;
    absoluteDownloadUrl: string | null;
  };
}

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PlatformAndroidAppTab: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [fileExists, setFileExists] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [absoluteDownloadUrl, setAbsoluteDownloadUrl] = useState<string | null>(null);

  const [config, setConfig] = useState<AndroidAppConfigState | null>(null);
  const [form, setForm] = useState({
    appName: 'RuangRT Android',
    versionName: '1.0.0',
    versionCode: 1,
    minAndroidVersion: 'Android 8.0+',
    releaseNotes: '',
    externalDownloadUrl: '',
    popupEnabled: true,
    popupBadge: 'Aplikasi Android Resmi',
    popupTitle: 'Pasang Aplikasi RuangRT di HP Anda',
    popupMessage: '',
    popupCtaLabel: 'Unduh Aplikasi (.APK)',
    popupSecondaryLabel: 'Nanti Saja',
    popupDelaySeconds: 2,
    popupPosition: 'bottom_right' as 'modal' | 'bottom_right',
    showOnlyOnMobile: false,
  });

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [mockupScreens, setMockupScreens] = useState<AndroidMockupScreenConfig[]>(DEFAULT_MOCKUP_SLOTS);
  const [uploadingMockupIdx, setUploadingMockupIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const syncFromResponse = useCallback((res: AdminAndroidAppResponse) => {
    setConfig(res.config);
    setFileExists(res.fileExists);
    setDownloadUrl(res.publicApp.downloadUrl);
    setAbsoluteDownloadUrl(res.publicApp.absoluteDownloadUrl);
    setMockupScreens(
      res.config.mockupScreens && res.config.mockupScreens.length === 3
        ? res.config.mockupScreens
        : DEFAULT_MOCKUP_SLOTS,
    );
    setForm({
      appName: res.config.appName,
      versionName: res.config.versionName,
      versionCode: res.config.versionCode,
      minAndroidVersion: res.config.minAndroidVersion,
      releaseNotes: res.config.releaseNotes,
      externalDownloadUrl: res.config.externalDownloadUrl ?? '',
      popupEnabled: res.config.popupEnabled,
      popupBadge: res.config.popupBadge,
      popupTitle: res.config.popupTitle,
      popupMessage: res.config.popupMessage,
      popupCtaLabel: res.config.popupCtaLabel,
      popupSecondaryLabel: res.config.popupSecondaryLabel,
      popupDelaySeconds: res.config.popupDelaySeconds,
      popupPosition: res.config.popupPosition,
      showOnlyOnMobile: res.config.showOnlyOnMobile,
    });
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<AdminAndroidAppResponse>('/api/v1/platform/android-app');
      syncFromResponse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengaturan aplikasi Android.');
    } finally {
      setLoading(false);
    }
  }, [syncFromResponse]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiJson<AdminAndroidAppResponse>('/api/v1/platform/android-app', {
        method: 'PATCH',
        body: JSON.stringify({
          appName: form.appName,
          versionName: form.versionName,
          versionCode: Number(form.versionCode) || 1,
          minAndroidVersion: form.minAndroidVersion,
          releaseNotes: form.releaseNotes,
          externalDownloadUrl: form.externalDownloadUrl.trim() || null,
          mockupScreens,
          popupEnabled: form.popupEnabled,
          popupBadge: form.popupBadge,
          popupTitle: form.popupTitle,
          popupMessage: form.popupMessage,
          popupCtaLabel: form.popupCtaLabel,
          popupSecondaryLabel: form.popupSecondaryLabel,
          popupDelaySeconds: Number(form.popupDelaySeconds) || 0,
          popupPosition: form.popupPosition,
          showOnlyOnMobile: form.showOnlyOnMobile,
        }),
      });
      syncFromResponse(res);
      setNotice('Pengaturan rilis Android & popup landing page berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadApk = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setError('File harus berekstensi .apk (paket aplikasi Android).');
      return;
    }
    if (file.size > 150 * 1024 * 1024) {
      setError('Ukuran file APK melebihi batas maksimal 150 MB.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    setError(null);
    setNotice(null);

    try {
      const token = await getActiveAuthToken();
      if (!token) {
        throw new Error('Sesi autentikasi berakhir. Silakan masuk ulang.');
      }

      const responseData = await new Promise<AdminAndroidAppResponse>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/v1/platform/android-app/upload', true);
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('Content-Type', 'application/vnd.android.package-archive');
        xhr.setRequestHeader('X-Apk-Filename', encodeURIComponent(file.name));
        xhr.setRequestHeader('X-Apk-Version', form.versionName.trim() || '1.0.0');
        xhr.setRequestHeader('X-Apk-Version-Code', String(Number(form.versionCode) || 1));

        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            setUploadProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
          }
        };

        xhr.onload = () => {
          try {
            const parsed = JSON.parse(xhr.responseText || '{}');
            if (xhr.status >= 200 && xhr.status < 300) {
              setUploadProgress(100);
              resolve(parsed as AdminAndroidAppResponse);
            } else {
              reject(new Error(parsed?.error?.message || `Gagal mengunggah APK (HTTP ${xhr.status}).`));
            }
          } catch {
            reject(new Error(`Gagal memproses respons unggahan (HTTP ${xhr.status}).`));
          }
        };

        xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah file APK.'));
        xhr.onabort = () => reject(new Error('Unggahan APK dibatalkan.'));
        xhr.send(file);
      });

      syncFromResponse(responseData);
      setSelectedFile(null);
      setNotice(`APK "${file.name}" (${formatBytes(file.size)}) berhasil diunggah dan langsung aktif di Landing Page.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah file APK.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleUploadMockupPhoto = async (slotIndex: number, file: File) => {
    setUploadingMockupIdx(slotIndex);
    setError(null);
    setNotice(null);
    try {
      const dataUrl = await fileToOptimizedImageDataUrl(file);
      const uploaded = await apiJson<{ url: string }>('/api/v1/uploads/image', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, folder: 'mockups' }),
      });

      const nextScreens = mockupScreens.map((item, idx) =>
        idx === slotIndex ? { ...item, imageUrl: uploaded.url } : item,
      );
      setMockupScreens(nextScreens);

      // Persist immediately so Landing Page reflects the new screenshot right away
      const res = await apiJson<AdminAndroidAppResponse>('/api/v1/platform/android-app', {
        method: 'PATCH',
        body: JSON.stringify({ mockupScreens: nextScreens }),
      });
      syncFromResponse(res);
      setNotice(`Foto ${MOCKUP_SLOT_TITLES[slotIndex]} berhasil diperbarui di Landing Page.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah foto mockup HP.');
    } finally {
      setUploadingMockupIdx(null);
    }
  };

  const handleResetMockupSlot = async (slotIndex: number) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const nextScreens = mockupScreens.map((item, idx) =>
        idx === slotIndex ? { ...DEFAULT_MOCKUP_SLOTS[slotIndex] } : item,
      );
      setMockupScreens(nextScreens);
      const res = await apiJson<AdminAndroidAppResponse>('/api/v1/platform/android-app', {
        method: 'PATCH',
        body: JSON.stringify({ mockupScreens: nextScreens }),
      });
      syncFromResponse(res);
      setNotice(`${MOCKUP_SLOT_TITLES[slotIndex]} dikembalikan ke foto bawaan.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mereset foto mockup.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteApk = async () => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiJson<AdminAndroidAppResponse>('/api/v1/platform/android-app/file', {
        method: 'DELETE',
      });
      syncFromResponse(res);
      setConfirmDeleteOpen(false);
      setNotice('File APK berhasil dihapus dari server.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus file APK.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyDownloadLink = async () => {
    const link = absoluteDownloadUrl || (downloadUrl ? `${window.location.origin}${downloadUrl}` : '');
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-36 rounded-2xl bg-white border border-[#DCE6E1] animate-pulse" />
        <div className="h-64 rounded-2xl bg-white border border-[#DCE6E1] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5 min-w-0 max-w-full">
      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#991B1B] flex items-start sm:items-center justify-between gap-3">
          <span className="break-words min-w-0">{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs font-bold underline shrink-0">
            Tutup
          </button>
        </div>
      )}

      {/* 1. Upload & Status APK Android */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 min-w-0">
        <div className="xl:col-span-7 min-w-0 overflow-hidden rounded-2xl border border-[#DCE6E1] bg-white p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#E8F1EE] text-[#173C35] flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#173C35]">Upload Aplikasi Android melalui File (.APK)</h2>
                <p className="text-xs text-[#52605A] mt-0.5 leading-relaxed">
                  Pilih file .apk dari perangkat Anda (HP atau laptop) agar pengunjung dapat langsung mengunduh dari Landing Page.
                </p>
              </div>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                fileExists || form.externalDownloadUrl.trim()
                  ? 'bg-[#E8F1EE] text-[#173C35]'
                  : 'bg-amber-100 text-[#B45309]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  fileExists || form.externalDownloadUrl.trim() ? 'bg-[#2E765D]' : 'bg-[#B45309]'
                }`}
              />
              {fileExists
                ? 'APK Aktif di Server'
                : form.externalDownloadUrl.trim()
                  ? 'Link Eksternal'
                  : 'Belum Ada APK'}
            </span>
          </div>

          {/* Dropzone & Direct File Picker Upload */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const dropped = e.dataTransfer.files?.[0];
              if (dropped && !uploading) {
                setSelectedFile(dropped);
                setError(null);
              }
            }}
            className={`rounded-2xl border-2 border-dashed p-4 sm:p-6 text-center transition-colors space-y-3.5 ${
              dragging
                ? 'border-[#2E765D] bg-[#E8F1EE]/70'
                : 'border-[#CBD9D2] bg-[#F7FAF8] hover:border-[#2E765D]/60'
            }`}
          >
            {/* No restrictive MIME accept so Android/iOS mobile file pickers never gray out .apk files */}
            <input
              id="superadmin-apk-file-input"
              ref={fileInputRef}
              type="file"
              className="sr-only"
              onChange={(e) => {
                const picked = e.target.files?.[0] ?? null;
                if (picked) {
                  setSelectedFile(picked);
                  setError(null);
                }
              }}
            />
            <div className="mx-auto w-11 h-11 rounded-2xl bg-white border border-[#DCE6E1] text-[#2E765D] flex items-center justify-center shadow-xs">
              <Upload className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#173C35]">
                Pilih File .APK dari Penyimpanan Perangkat
              </p>
              <p className="text-xs text-[#52605A] leading-relaxed">
                Format: <strong>.apk</strong> · Maksimal <strong>150 MB</strong> · Bisa pilih dari File Manager HP atau tarik-lepas di laptop.
              </p>
            </div>

            {selectedFile && (
              <div className="mx-auto max-w-md rounded-xl border border-[#C6DBD0] bg-white px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileArchive className="w-4 h-4 text-[#2E765D] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#173C35] truncate">{selectedFile.name}</p>
                    <p className="text-[11px] text-[#52605A] tabular-nums">{formatBytes(selectedFile.size)}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => {
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  aria-label="Batalkan pilihan file"
                  className="p-1.5 rounded-lg text-[#64748B] hover:text-[#173C35] hover:bg-[#F3F7F4] shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
              <label
                htmlFor="superadmin-apk-file-input"
                className={`rukunin-btn-outline min-h-[42px] px-4 text-xs cursor-pointer justify-center ${
                  uploading ? 'pointer-events-none opacity-60' : ''
                }`}
              >
                <FileArchive className="w-4 h-4 shrink-0 text-[#2E765D]" />
                <span>{selectedFile ? 'Ganti File APK' : 'Pilih File dari Perangkat'}</span>
              </label>

              <button
                type="button"
                disabled={uploading || !selectedFile}
                onClick={() => {
                  if (selectedFile) void handleUploadApk(selectedFile);
                }}
                className="rukunin-btn-primary min-h-[42px] px-5 text-xs disabled:opacity-50 justify-center"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>{uploading ? `Mengunggah (${uploadProgress}%)...` : 'Upload File APK Sekarang'}</span>
              </button>
            </div>

            {uploading && (
              <div className="pt-1 max-w-md mx-auto space-y-1.5">
                <div className="h-2 w-full rounded-full bg-[#DCE6E1] overflow-hidden">
                  <div
                    className="h-full bg-[#2E765D] transition-all duration-150"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="text-[11px] font-semibold text-[#173C35] tabular-nums">
                  Mengunggah paket aplikasi ke server... {uploadProgress}%
                </p>
              </div>
            )}
          </div>

          {/* Active File Summary */}
          <div className="rounded-xl border border-[#DCE6E1] bg-[#F8FAF9] p-3.5 sm:p-4 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#52605A]">
                File APK Aktif Saat Ini
              </p>
              <span className="text-xs font-semibold text-[#2E765D] tabular-nums">
                Total Unduhan: {config?.downloadCount ?? 0}x
              </span>
            </div>

            {fileExists && config?.apkFileName ? (
              <div className="space-y-3 min-w-0">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-lg bg-white border border-[#E2EAE6] p-2.5 min-w-0">
                    <p className="text-[11px] text-[#52605A]">Nama File</p>
                    <p className="font-bold text-[#173C35] truncate mt-0.5" title={config.apkOriginalName || config.apkFileName}>
                      {config.apkOriginalName || config.apkFileName}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white border border-[#E2EAE6] p-2.5 min-w-0">
                    <p className="text-[11px] text-[#52605A]">Ukuran &amp; Versi</p>
                    <p className="font-bold text-[#173C35] tabular-nums mt-0.5">
                      v{config.versionName} · {formatBytes(config.apkSizeBytes)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white border border-[#E2EAE6] p-2.5 min-w-0">
                    <p className="text-[11px] text-[#52605A]">Diunggah Pada</p>
                    <p className="font-bold text-[#173C35] mt-0.5 break-words">
                      {config.apkUploadedAt ? formatDateTimeId(config.apkUploadedAt) : '-'}
                    </p>
                  </div>
                </div>

                {config.apkSha256 && (
                  <p className="text-[11px] font-mono text-[#52605A] break-all" title={config.apkSha256}>
                    SHA-256: {config.apkSha256}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
                  {downloadUrl && (
                    <a
                      href={downloadUrl}
                      download
                      className="rukunin-btn-outline min-h-[38px] px-3 text-xs justify-center"
                    >
                      <Download className="w-3.5 h-3.5 text-[#2E765D]" />
                      <span>Tes Unduh APK</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyDownloadLink()}
                    className="rukunin-btn-outline min-h-[38px] px-3 text-xs justify-center"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#2E765D]" />
                    <span>{copiedLink ? 'Tautan Tersalin!' : 'Salin Link Unduh'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#DC2626]/30 text-xs font-semibold text-[#DC2626] hover:bg-red-50 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus APK</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#52605A] leading-relaxed">
                Belum ada file APK yang tersimpan di server. Pilih file <code className="font-mono">.apk</code> di atas lalu klik <strong>Upload File APK Sekarang</strong>, atau isi URL eksternal cadangan.
              </p>
            )}
          </div>
        </div>

        {/* Metadata Rilis Form */}
        <form
          onSubmit={handleSaveConfig}
          className="xl:col-span-5 min-w-0 overflow-hidden rounded-2xl border border-[#DCE6E1] bg-white p-4 sm:p-6 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-3.5">
            <div>
              <h3 className="text-base font-bold text-[#173C35]">Detail Versi &amp; Catatan Rilis</h3>
              <p className="text-xs text-[#52605A] mt-0.5">
                Informasi ini tampil di bagian instalasi aplikasi pada Landing Page.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">Versi Aplikasi</label>
                <input
                  type="text"
                  value={form.versionName}
                  onChange={(e) => setForm((prev) => ({ ...prev, versionName: e.target.value }))}
                  placeholder="1.2.0"
                  className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm focus:outline-none focus:border-[#2E765D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">Kode Versi</label>
                <input
                  type="number"
                  min={1}
                  value={form.versionCode}
                  onChange={(e) => setForm((prev) => ({ ...prev, versionCode: Number(e.target.value) || 1 }))}
                  className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm tabular-nums focus:outline-none focus:border-[#2E765D]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">Nama Aplikasi</label>
                <input
                  type="text"
                  value={form.appName}
                  onChange={(e) => setForm((prev) => ({ ...prev, appName: e.target.value }))}
                  placeholder="RuangRT Android"
                  className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm focus:outline-none focus:border-[#2E765D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">Minimal Android</label>
                <input
                  type="text"
                  value={form.minAndroidVersion}
                  onChange={(e) => setForm((prev) => ({ ...prev, minAndroidVersion: e.target.value }))}
                  placeholder="Android 8.0+"
                  className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm focus:outline-none focus:border-[#2E765D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">
                Catatan Rilis / Apa yang Baru
              </label>
              <textarea
                rows={3}
                value={form.releaseNotes}
                onChange={(e) => setForm((prev) => ({ ...prev, releaseNotes: e.target.value }))}
                placeholder="Contoh: Perbaikan audio Walkie-Talkie, peta rumah warga per RT, dan jadwal ronda..."
                className="w-full p-3 rounded-xl border border-[#DCE6E1] text-xs leading-relaxed focus:outline-none focus:border-[#2E765D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1 inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[#2E765D]" />
                <span>URL Unduhan Eksternal (Opsional / Cadangan)</span>
              </label>
              <input
                type="url"
                value={form.externalDownloadUrl}
                onChange={(e) => setForm((prev) => ({ ...prev, externalDownloadUrl: e.target.value }))}
                placeholder="https://... (dipakai jika tidak upload APK langsung)"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-xs focus:outline-none focus:border-[#2E765D]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rukunin-btn-primary w-full h-10 text-xs disabled:opacity-60"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Metadata & Pengaturan Popup'}</span>
          </button>
        </form>
      </div>

      {/* 2. Kelola Foto Mockup 3 HP untuk Landing Page */}
      <form
        onSubmit={handleSaveConfig}
        className="rounded-2xl border border-[#DCE6E1] bg-white p-4 sm:p-6 space-y-5 overflow-hidden min-w-0"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7EFEA] pb-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E8F1EE] text-[#173C35] flex items-center justify-center shrink-0">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#173C35]">Foto Mockup 3 HP di Landing Page</h2>
              <p className="text-xs text-[#52605A] mt-0.5 leading-relaxed">
                Ubah screenshot, judul, dan keterangan pada 3 tampilan HP Android yang tampil berdampingan di halaman depan website.
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full sm:w-auto rukunin-btn-primary min-h-[38px] px-4 text-xs disabled:opacity-60 justify-center"
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Label & Foto Mockup'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-w-0">
          {mockupScreens.map((screen, idx) => {
            const isSlotUploading = uploadingMockupIdx === idx;
            const inputId = `mockup-upload-slot-${idx}`;
            return (
              <div
                key={idx}
                className="rounded-2xl border border-[#DCE6E1] bg-[#F8FBF9] p-4 flex flex-col justify-between gap-3.5 min-w-0"
              >
                <div className="space-y-3 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#173C35]">
                      <Smartphone className="w-3.5 h-3.5 text-[#2E765D] shrink-0" />
                      <span>{MOCKUP_SLOT_TITLES[idx]}</span>
                    </span>
                    <button
                      type="button"
                      disabled={saving || isSlotUploading}
                      onClick={() => void handleResetMockupSlot(idx)}
                      title="Kembalikan ke screenshot bawaan"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#52605A] hover:text-[#173C35] disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>

                  {/* Mini Phone Mockup Preview */}
                  <div className="mx-auto w-[132px] rounded-[20px] p-[5px] bg-gradient-to-b from-[#2B3734] via-[#17211F] to-[#111917] shadow-md">
                    <div className="relative overflow-hidden rounded-[15px] bg-white aspect-[9/19.2]">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 z-10 h-1.5 w-1.5 rounded-full bg-[#111917]/80"
                      />
                      <img
                        src={screen.imageUrl}
                        alt={screen.label}
                        className="h-full w-full object-cover object-top"
                      />
                    </div>
                  </div>

                  <div>
                    <input
                      id={inputId}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          void handleUploadMockupPhoto(idx, file);
                          e.target.value = '';
                        }
                      }}
                    />
                    <label
                      htmlFor={inputId}
                      className={`w-full rukunin-btn-outline min-h-[38px] px-3 text-xs cursor-pointer justify-center ${
                        isSlotUploading ? 'pointer-events-none opacity-60' : ''
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5 text-[#2E765D] shrink-0" />
                      <span>{isSlotUploading ? 'Mengunggah foto...' : 'Ganti Foto dari File'}</span>
                    </label>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#202925] mb-1">
                        Judul Layar
                      </label>
                      <input
                        type="text"
                        value={screen.label}
                        onChange={(e) =>
                          setMockupScreens((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item)),
                          )
                        }
                        placeholder="Contoh: Peta Rumah Warga"
                        className="w-full h-9 px-2.5 rounded-lg border border-[#DCE6E1] bg-white text-xs focus:outline-none focus:border-[#2E765D]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#202925] mb-1">
                        Keterangan Singkat
                      </label>
                      <textarea
                        rows={2}
                        value={screen.caption}
                        onChange={(e) =>
                          setMockupScreens((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, caption: e.target.value } : item)),
                          )
                        }
                        placeholder="Penjelasan singkat layar aplikasi..."
                        className="w-full p-2.5 rounded-lg border border-[#DCE6E1] bg-white text-xs leading-snug focus:outline-none focus:border-[#2E765D]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </form>

      {/* 3. Pembuat Popup Promosi Instal Aplikasi untuk Landing Page */}
      <form
        onSubmit={handleSaveConfig}
        className="rounded-2xl border border-[#DCE6E1] bg-white p-4 sm:p-6 space-y-5 overflow-hidden min-w-0"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7EFEA] pb-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#E8F1EE] text-[#173C35] flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#173C35]">Pembuat Popup Promosi Landing Page</h2>
              <p className="text-xs text-[#52605A] mt-0.5 leading-relaxed">
                Atur popup pemberitahuan di halaman depan website agar pengunjung tahu dan langsung memasang aplikasi Android RuangRT.
              </p>
            </div>
          </div>

          <label className="w-full sm:w-auto inline-flex items-center gap-2.5 cursor-pointer select-none rounded-xl border border-[#DCE6E1] bg-[#F7FAF8] px-3.5 py-2">
            <input
              type="checkbox"
              checked={form.popupEnabled}
              onChange={(e) => setForm((prev) => ({ ...prev, popupEnabled: e.target.checked }))}
              className="h-4 w-4 rounded accent-[#173C35] shrink-0"
            />
            <span className="text-xs font-bold text-[#173C35]">
              {form.popupEnabled ? 'Popup Aktif di Landing Page' : 'Popup Nonaktif'}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start min-w-0">
          {/* Controls */}
          <div className="lg:col-span-7 min-w-0 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">Gaya / Posisi Popup</label>
                <select
                  value={form.popupPosition}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      popupPosition: e.target.value === 'modal' ? 'modal' : 'bottom_right',
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] bg-white text-xs font-medium focus:outline-none focus:border-[#2E765D]"
                >
                  <option value="bottom_right">Kartu Melayang (Pojok Kanan Bawah / Bawah HP)</option>
                  <option value="modal">Modal Fokus di Tengah Layar</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">
                  Jeda Muncul (Detik)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={form.popupDelaySeconds}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      popupDelaySeconds: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-xs tabular-nums focus:outline-none focus:border-[#2E765D]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">Label Badge Kecil</label>
                <input
                  type="text"
                  value={form.popupBadge}
                  onChange={(e) => setForm((prev) => ({ ...prev, popupBadge: e.target.value }))}
                  placeholder="Aplikasi Android Resmi"
                  className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-xs focus:outline-none focus:border-[#2E765D]"
                />
              </div>
              <div className="flex items-end">
                <label className="w-full h-10 inline-flex items-center gap-2 px-3 rounded-xl border border-[#DCE6E1] bg-[#F8FAF9] cursor-pointer text-xs font-medium text-[#202925]">
                  <input
                    type="checkbox"
                    checked={form.showOnlyOnMobile}
                    onChange={(e) => setForm((prev) => ({ ...prev, showOnlyOnMobile: e.target.checked }))}
                    className="h-4 w-4 rounded accent-[#173C35]"
                  />
                  <span>Tampilkan khusus pengunjung HP</span>
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Judul Popup</label>
              <input
                type="text"
                value={form.popupTitle}
                onChange={(e) => setForm((prev) => ({ ...prev, popupTitle: e.target.value }))}
                placeholder="Pasang Aplikasi RuangRT di HP Anda"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm font-medium focus:outline-none focus:border-[#2E765D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Isi Pesan Promosi</label>
              <textarea
                rows={3}
                value={form.popupMessage}
                onChange={(e) => setForm((prev) => ({ ...prev, popupMessage: e.target.value }))}
                placeholder="Tulis ajakan singkat agar warga menginstal aplikasi Android RuangRT..."
                className="w-full p-3 rounded-xl border border-[#DCE6E1] text-xs leading-relaxed focus:outline-none focus:border-[#2E765D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">Teks Tombol Utama</label>
                <input
                  type="text"
                  value={form.popupCtaLabel}
                  onChange={(e) => setForm((prev) => ({ ...prev, popupCtaLabel: e.target.value }))}
                  placeholder="Unduh Aplikasi (.APK)"
                  className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-xs focus:outline-none focus:border-[#2E765D]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">Teks Tombol Tutup</label>
                <input
                  type="text"
                  value={form.popupSecondaryLabel}
                  onChange={(e) => setForm((prev) => ({ ...prev, popupSecondaryLabel: e.target.value }))}
                  placeholder="Nanti Saja"
                  className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-xs focus:outline-none focus:border-[#2E765D]"
                />
              </div>
            </div>

            <div className="pt-1 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
              <button
                type="submit"
                disabled={saving}
                className="rukunin-btn-primary min-h-[40px] px-5 text-xs disabled:opacity-60 justify-center"
              >
                <Save className="w-4 h-4 shrink-0" />
                <span>{saving ? 'Menyimpan...' : 'Terapkan ke Landing Page'}</span>
              </button>
              <a
                href="/#aplikasi"
                target="_blank"
                rel="noreferrer"
                className="rukunin-btn-outline min-h-[40px] px-4 text-xs justify-center"
              >
                <ExternalLink className="w-3.5 h-3.5 text-[#2E765D]" />
                <span>Buka Landing Page</span>
              </a>
            </div>
          </div>

          {/* Live Preview */}
          <div className="lg:col-span-5 min-w-0">
            <div className="rounded-2xl border border-[#DCE6E1] bg-[#EFF5F1] p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#173C35] min-w-0">
                  <Eye className="w-3.5 h-3.5 text-[#2E765D] shrink-0" />
                  <span className="truncate">Pratinjau Popup Pengunjung</span>
                </span>
                <span className="text-[11px] font-semibold text-[#52605A] shrink-0">
                  {form.popupPosition === 'modal' ? 'Mode Modal' : 'Mode Floating'}
                </span>
              </div>

              <div
                className={`rounded-2xl border border-[#CFE0D7] bg-white shadow-md overflow-hidden transition-opacity ${
                  form.popupEnabled ? 'opacity-100' : 'opacity-50'
                }`}
              >
                <div className="bg-[#173C35] text-white px-4 py-3 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                      <Smartphone className="w-4 h-4 text-[#A7F3D0]" />
                    </span>
                    <span className="text-[11px] font-bold text-[#D1FAE5] truncate">
                      {form.popupBadge || 'Aplikasi Android Resmi'}
                    </span>
                  </div>
                  <span className="w-6 h-6 rounded-lg bg-white/10 inline-flex items-center justify-center text-white/80 shrink-0">
                    <X className="w-3.5 h-3.5" />
                  </span>
                </div>
                <div className="p-4 space-y-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#173C35] leading-snug break-words">
                      {form.popupTitle || 'Pasang Aplikasi RuangRT di HP Anda'}
                    </p>
                    <p className="text-xs text-[#52605A] leading-relaxed mt-1 break-words">
                      {form.popupMessage || 'Akses fitur RT dan Walkie-Talkie Siaga lebih cepat dari HP Android.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#2E765D] font-semibold">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F1EE] px-2.5 py-0.5">
                      <Tag className="w-3 h-3" />
                      v{form.versionName || '1.0.0'}
                    </span>
                    {config?.apkSizeBytes && (
                      <span className="rounded-full bg-[#F1F6F3] px-2.5 py-0.5 text-[#52605A]">
                        {formatBytes(config.apkSizeBytes)}
                      </span>
                    )}
                    <span className="rounded-full bg-[#F1F6F3] px-2.5 py-0.5 text-[#52605A]">
                      {form.minAndroidVersion || 'Android 8.0+'}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <span className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 rounded-xl bg-[#173C35] text-white text-xs font-bold text-center">
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>{form.popupCtaLabel || 'Unduh Aplikasi (.APK)'}</span>
                    </span>
                    <span className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-xl border border-[#DCE6E1] text-xs font-semibold text-[#52605A]">
                      {form.popupSecondaryLabel || 'Nanti Saja'}
                    </span>
                  </div>
                </div>
              </div>

              {!form.popupEnabled && (
                <p className="text-[11px] text-center text-[#B45309] font-medium">
                  Popup sedang nonaktif. Centang "Popup Aktif di Landing Page" untuk menampilkannya.
                </p>
              )}
            </div>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Hapus File APK dari Server?"
        description="File APK yang tersimpan di server akan dihapus. Pengunjung tidak dapat mengunduh sampai Anda mengunggah file APK baru atau mengisi URL eksternal."
        confirmLabel="Ya, Hapus APK"
        danger
        loading={saving}
        onConfirm={handleDeleteApk}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
};
