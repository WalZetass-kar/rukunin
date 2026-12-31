import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  PenTool,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { formatDateId, formatDateTimeId } from '../lib/format.ts';
import { ConfirmDialog, EmptyState, FloatingToast, Modal, PaginationBar, StatusLabel, usePagination } from './UIPrimitives.tsx';
import { SignatureModal } from './SignatureManager.tsx';

export interface LetterItem {
  id: string;
  tenantName: string;
  tenantAddress: string | null;
  tenantDistrict: string | null;
  tenantCity: string | null;
  tenantLogoUrl?: string | null;
  requesterUserId: string;
  applicantName: string;
  applicantNik: string | null;
  houseCode: string | null;
  letterType: string;
  letterTypeLabel: string;
  formalTitle: string;
  purpose: string;
  notes: string | null;
  status: 'pending' | 'approved' | 'rejected';
  letterNumber: string | null;
  verifyCode: string | null;
  approvedByName: string | null;
  approvedSignatureUrl?: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
}

const LETTER_TYPE_OPTIONS = [
  { value: 'domisili', label: 'Surat Keterangan Domisili' },
  { value: 'ktp_kk', label: 'Surat Pengantar KTP / KK' },
  { value: 'sktm', label: 'Surat Keterangan Tidak Mampu (SKTM)' },
  { value: 'usaha', label: 'Surat Keterangan Usaha (SKU)' },
  { value: 'nikah', label: 'Surat Pengantar Nikah' },
  { value: 'kematian', label: 'Surat Keterangan Kematian' },
  { value: 'lainnya', label: 'Surat Pengantar Umum' },
];

export const LettersView: React.FC<{
  role: string;
  currentUserId: string;
  defaultApplicantName?: string;
  defaultHouseCode?: string | null;
}> = ({ role, currentUserId, defaultApplicantName, defaultHouseCode }) => {
  const canManage = role === 'rt_chair';
  const qrPrintContainerRef = useRef<HTMLDivElement | null>(null);
  const [letters, setLetters] = useState<LetterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    letterType: 'domisili',
    applicantName: defaultApplicantName || '',
    applicantNik: '',
    houseCode: defaultHouseCode || '',
    purpose: '',
    notes: '',
  });

  const [printTarget, setPrintTarget] = useState<LetterItem | null>(null);
  const [rejectTarget, setRejectTarget] = useState<LetterItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<LetterItem | null>(null);
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);

  const loadLetters = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiJson<{ letters: LetterItem[] }>('/api/v1/letters');
      setLetters(res.letters);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data surat pengantar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLetters();
  }, [loadLetters]);

  const stats = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const l of letters) {
      if (l.status === 'pending') pending += 1;
      else if (l.status === 'approved') approved += 1;
      else if (l.status === 'rejected') rejected += 1;
    }
    return { total: letters.length, pending, approved, rejected };
  }, [letters]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return letters.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.applicantName.toLowerCase().includes(q) ||
        l.letterTypeLabel.toLowerCase().includes(q) ||
        l.purpose.toLowerCase().includes(q) ||
        (l.letterNumber ?? '').toLowerCase().includes(q) ||
        (l.houseCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [letters, search, statusFilter]);

  const {
    page: letterPage,
    setPage: setLetterPage,
    totalPages: letterTotalPages,
    totalItems: letterTotalItems,
    pageItems: pagedLetters,
  } = usePagination(filtered, 10);

  useEffect(() => {
    setLetterPage(1);
  }, [search, statusFilter, setLetterPage]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson('/api/v1/letters', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setCreateOpen(false);
      setForm({
        letterType: 'domisili',
        applicantName: defaultApplicantName || '',
        applicantNik: '',
        houseCode: defaultHouseCode || '',
        purpose: '',
        notes: '',
      });
      await loadLetters();
      setNotice('Pengajuan surat pengantar berhasil dikirim ke pengurus RT.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengajukan surat.');
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async (item: LetterItem) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/letters/${item.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'approve' }),
      });
      await loadLetters();
      setNotice(`Surat untuk ${item.applicantName} berhasil disetujui & diberi nomor resmi + QR verifikasi.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyetujui surat.');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/letters/${rejectTarget.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ action: 'reject', rejectionReason: rejectReason }),
      });
      setRejectTarget(null);
      setRejectReason('');
      await loadLetters();
      setNotice('Pengajuan surat ditolak.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menolak surat.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/v1/letters/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      await loadLetters();
      setNotice('Data pengajuan surat dihapus.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus surat.');
    } finally {
      setBusy(false);
    }
  };

  const verifyUrlFor = (code: string | null) =>
    code && typeof window !== 'undefined' ? `${window.location.origin}/verifikasi-surat/${code}` : '';

  const escapeHtml = (val: string) =>
    val
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const handlePrintOfficialLetter = (item: LetterItem) => {
    const qrSvgMarkup = qrPrintContainerRef.current?.querySelector('svg')?.outerHTML ?? '';
    const addressLine =
      [item.tenantAddress, item.tenantDistrict, item.tenantCity].filter(Boolean).join(', ') ||
      'Sekretariat Pengurus RT/RW';
    const cityLabel = item.tenantCity || 'Sekretariat RT';
    const issuedDate = formatDateId(item.approvedAt || item.createdAt);
    const verifyHost = typeof window !== 'undefined' ? window.location.host : 'ruangrt.walworks.my.id';

    const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(item.formalTitle)} - ${escapeHtml(item.applicantName)}</title>
  <style>
    @page { size: A4 portrait; margin: 20mm 22mm 20mm 24mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
      font-family: "Times New Roman", Times, Georgia, serif;
      font-size: 12pt;
      line-height: 1.55;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet { width: 100%; }
    .kop {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      text-align: center;
      padding-bottom: 10px;
      border-bottom: 3pt solid #000000;
      position: relative;
      margin-bottom: 24px;
    }
    .kop-logo {
      width: 62px;
      height: 62px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .kop-text {
      flex: 1;
      text-align: center;
    }
    .kop::after {
      content: "";
      position: absolute;
      left: 0;
      right: 0;
      bottom: -5.5pt;
      border-bottom: 1pt solid #000000;
    }
    .kop-org {
      font-size: 11pt;
      font-weight: 700;
      letter-spacing: 0.8px;
      text-transform: uppercase;
      margin: 0;
      line-height: 1.3;
    }
    .kop-rt {
      font-size: 15pt;
      font-weight: 700;
      text-transform: uppercase;
      margin: 2px 0;
      letter-spacing: 0.6px;
      line-height: 1.25;
    }
    .kop-addr {
      font-size: 10pt;
      margin: 2px 0 0;
      line-height: 1.3;
    }
    .judul-wrap {
      text-align: center;
      margin: 22px 0 20px;
    }
    .judul {
      display: inline-block;
      font-size: 13pt;
      font-weight: 700;
      text-transform: uppercase;
      border-bottom: 1.2pt solid #000000;
      padding-bottom: 2px;
      letter-spacing: 0.5px;
      margin: 0;
    }
    .nomor {
      font-size: 11.5pt;
      margin: 5px 0 0;
    }
    .paragraf {
      text-align: justify;
      text-indent: 1.25cm;
      margin: 0 0 12px;
    }
    .bio-table {
      width: calc(100% - 1.25cm);
      margin: 10px 0 16px 1.25cm;
      border-collapse: collapse;
    }
    .bio-table td {
      padding: 3.5px 2px;
      vertical-align: top;
      font-size: 12pt;
      line-height: 1.45;
    }
    .bio-label { width: 145px; }
    .bio-colon { width: 18px; text-align: center; }
    .bio-val-strong { font-weight: 700; }
    .footer-sign {
      margin-top: 34px;
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px;
      page-break-inside: avoid;
    }
    .qr-verify {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 4px;
      max-width: 220px;
    }
    .qr-verify svg {
      width: 68px;
      height: 68px;
      display: block;
    }
    .qr-caption {
      font-size: 8pt;
      line-height: 1.35;
      color: #222222;
      margin: 0;
    }
    .qr-code {
      font-family: "Courier New", Courier, monospace;
      font-weight: 700;
      font-size: 8.5pt;
    }
    .sign-block {
      width: 240px;
      text-align: center;
    }
    .sign-place { margin: 0; font-size: 11.5pt; }
    .sign-role { margin: 2px 0 0; font-size: 11.5pt; font-weight: 700; }
    .sign-space { height: 70px; display: flex; align-items: center; justify-content: center; }
    .sign-img { max-height: 62px; max-width: 190px; object-fit: contain; mix-blend-mode: multiply; }
    .sign-name {
      display: inline-block;
      margin: 0;
      font-size: 12pt;
      font-weight: 700;
      border-bottom: 1pt solid #000000;
      padding: 0 8px 1px;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="kop">
      ${
        item.tenantLogoUrl
          ? `<img class="kop-logo" src="${escapeHtml(
              item.tenantLogoUrl.startsWith('http')
                ? item.tenantLogoUrl
                : `${typeof window !== 'undefined' ? window.location.origin : ''}${item.tenantLogoUrl}`,
            )}" alt="Logo RT" />`
          : ''
      }
      <div class="kop-text">
        <p class="kop-org">PENGURUS RUKUN TETANGGA / RUKUN WARGA</p>
        <p class="kop-rt">${escapeHtml(item.tenantName)}</p>
        <p class="kop-addr">Sekretariat: ${escapeHtml(addressLine)}</p>
      </div>
      ${item.tenantLogoUrl ? '<div style="width:62px;flex-shrink:0;"></div>' : ''}
    </div>

    <div class="judul-wrap">
      <h1 class="judul">${escapeHtml(item.formalTitle)}</h1>
      <p class="nomor">Nomor : ${escapeHtml(item.letterNumber || '-')}</p>
    </div>

    <p class="paragraf">
      Yang bertanda tangan di bawah ini Pengurus <strong>${escapeHtml(item.tenantName)}</strong> menerangkan dengan sebenarnya bahwa:
    </p>

    <table class="bio-table">
      <tr>
        <td class="bio-label">Nama Lengkap</td>
        <td class="bio-colon">:</td>
        <td class="bio-val-strong">${escapeHtml(item.applicantName)}</td>
      </tr>
      ${
        item.applicantNik
          ? `<tr>
        <td class="bio-label">NIK</td>
        <td class="bio-colon">:</td>
        <td>${escapeHtml(item.applicantNik)}</td>
      </tr>`
          : ''
      }
      ${
        item.houseCode
          ? `<tr>
        <td class="bio-label">Alamat / Blok</td>
        <td class="bio-colon">:</td>
        <td>Rumah ${escapeHtml(item.houseCode)}, ${escapeHtml(item.tenantName)}</td>
      </tr>`
          : ''
      }
      <tr>
        <td class="bio-label">Keperluan</td>
        <td class="bio-colon">:</td>
        <td>${escapeHtml(item.purpose)}</td>
      </tr>
      ${
        item.notes
          ? `<tr>
        <td class="bio-label">Keterangan</td>
        <td class="bio-colon">:</td>
        <td>${escapeHtml(item.notes)}</td>
      </tr>`
          : ''
      }
    </table>

    <p class="paragraf">
      Berdasarkan catatan administrasi kependudukan kami, yang bersangkutan adalah benar warga yang bertempat tinggal/berdomisili di lingkungan <strong>${escapeHtml(item.tenantName)}</strong>.
    </p>

    <p class="paragraf">
      Demikian surat ini kami buat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya.
    </p>

    <div class="footer-sign">
      <div class="qr-verify">
        ${qrSvgMarkup}
        <p class="qr-caption">
          Kode Verifikasi: <span class="qr-code">${escapeHtml(item.verifyCode || '-')}</span><br/>
          Cek keaslian: ${escapeHtml(verifyHost)}/verifikasi-surat/${escapeHtml(item.verifyCode || '')}
        </p>
      </div>

      <div class="sign-block">
        <p class="sign-place">${escapeHtml(cityLabel)}, ${escapeHtml(issuedDate)}</p>
        <p class="sign-role">Ketua ${escapeHtml(item.tenantName)},</p>
        <div class="sign-space">
          ${
            item.approvedSignatureUrl
              ? `<img class="sign-img" src="${escapeHtml(
                  item.approvedSignatureUrl.startsWith('http')
                    ? item.approvedSignatureUrl
                    : `${typeof window !== 'undefined' ? window.location.origin : ''}${item.approvedSignatureUrl}`,
                )}" alt="Tanda tangan" />`
              : ''
          }
        </div>
        <p class="sign-name">${escapeHtml(item.approvedByName || 'Ketua RT')}</p>
      </div>
    </div>
  </div>
</body>
</html>`;

    // Print via hidden same-page iframe (reliable on desktop & mobile, never blocked by popup blocker, zero app UI chrome)
    const existingFrame = document.getElementById('ruangrt-letter-print-frame');
    if (existingFrame) existingFrame.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'ruangrt-letter-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      iframe.remove();
      window.print();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    window.setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => {
          iframe.remove();
        }, 2500);
      }
    }, 180);
  };

  return (
    <div className="space-y-5 min-w-0">
      {/* Header */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">Layanan Surat Pengantar RT</h1>
          <p className="text-xs text-[#52605A] mt-0.5">
            {canManage
              ? 'Kelola pengajuan surat warga (hanya Ketua RT & pemohon yang dapat melihat isi surat), terbitkan nomor resmi + PDF ber-QR.'
              : 'Surat pengantar bersifat pribadi — hanya Anda dan Ketua RT yang dapat melihat pengajuan serta dokumen PDF resmi Anda.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSignatureModalOpen(true)}
            className="rukunin-btn-outline min-h-[40px] px-3.5 text-xs shrink-0"
          >
            <PenTool className="w-3.5 h-3.5 text-[#2E7D5B] shrink-0" />
            <span>Tanda Tangan Saya</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setForm((prev) => ({
                ...prev,
                applicantName: prev.applicantName || defaultApplicantName || '',
                houseCode: prev.houseCode || defaultHouseCode || '',
              }));
              setCreateOpen(true);
            }}
            className="rukunin-btn-primary min-h-[40px] px-4 text-xs shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Ajukan Surat Baru</span>
          </button>
        </div>
      </div>

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      {error && (
        <div className="no-print rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-xs sm:text-sm text-[#991B1B] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs font-bold underline shrink-0">
            Tutup
          </button>
        </div>
      )}

      {/* Stat Cards */}
      <div className="no-print grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Pengajuan', value: stats.total, icon: FileText, tone: 'text-[#173C35] bg-[#E8F1EE]' },
          { label: 'Menunggu ACC', value: stats.pending, icon: Clock, tone: 'text-[#B45309] bg-amber-100' },
          { label: 'Disetujui & Siap Cetak', value: stats.approved, icon: FileCheck2, tone: 'text-[#2E765D] bg-[#E8F1EE]' },
          { label: 'Ditolak', value: stats.rejected, icon: XCircle, tone: 'text-[#DC2626] bg-red-100' },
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

      {/* Filter Toolbar */}
      <div className="no-print rukunin-stagger-item rukunin-stagger-2 rukunin-toolbar p-3 flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama pemohon, jenis surat, nomor surat, blok..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-[#DCE6E1] text-xs bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-[#173C35] text-white'
                  : 'bg-[#EEF4F0] text-[#4C655D] hover:text-[#173C35]'
              }`}
            >
              {st === 'all' ? 'Semua' : st === 'pending' ? 'Menunggu' : st === 'approved' ? 'Disetujui' : 'Ditolak'}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div className="no-print space-y-3">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-24 rounded-2xl border border-[#DCE6E1] bg-white animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Belum ada pengajuan surat"
            description="Klik tombol Ajukan Surat Baru untuk membuat surat keterangan domisili, pengantar KTP/KK, SKTM, atau surat lainnya."
          />
        ) : (
          pagedLetters.map((item, idx) => (
            <div
              key={item.id}
              style={{ ['--item-idx' as string]: idx }}
              className="rukunin-list-item rukunin-card-interactive rukunin-card-info rounded-2xl border bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#173C35]">{item.letterTypeLabel}</span>
                  <StatusLabel
                    tone={
                      item.status === 'approved'
                        ? 'success'
                        : item.status === 'rejected'
                          ? 'danger'
                          : 'warning'
                    }
                  >
                    {item.status === 'approved'
                      ? 'Disetujui'
                      : item.status === 'rejected'
                        ? 'Ditolak'
                        : 'Menunggu ACC'}
                  </StatusLabel>
                  {item.letterNumber && (
                    <span className="text-[11px] font-mono font-semibold text-[#2E765D] bg-[#E8F1EE] px-2 py-0.5 rounded-md">
                      {item.letterNumber}
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#202925] font-medium">
                  Pemohon: <strong>{item.applicantName}</strong>
                  {item.houseCode ? ` · Rumah ${item.houseCode}` : ''}
                  {item.applicantNik ? ` · NIK ${item.applicantNik}` : ''}
                </p>

                <p className="text-xs text-[#52605A] leading-relaxed break-words">
                  Keperluan: {item.purpose}
                </p>

                {item.rejectionReason && (
                  <p className="text-xs text-[#DC2626] font-medium">
                    Alasan penolakan: {item.rejectionReason}
                  </p>
                )}

                <p className="text-[11px] text-[#64748B]">
                  Diajukan {formatDateTimeId(item.createdAt)}
                  {item.approvedAt && item.approvedByName
                    ? ` · Disetujui oleh ${item.approvedByName} (${formatDateId(item.approvedAt)})`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.status === 'approved' && (
                  <button
                    type="button"
                    onClick={() => setPrintTarget(item)}
                    className="rukunin-btn-primary min-h-[38px] px-3.5 text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Lihat &amp; Cetak PDF</span>
                  </button>
                )}

                {canManage && item.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleApprove(item)}
                      className="rukunin-btn-primary min-h-[38px] px-3.5 text-xs disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Setujui &amp; Terbitkan</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRejectTarget(item);
                        setRejectReason('');
                      }}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-[#DC2626]/35 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Tolak</span>
                    </button>
                  </>
                )}

                {(canManage || (item.requesterUserId === currentUserId && item.status === 'pending')) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDeleteTarget(item)}
                    title="Hapus pengajuan"
                    className="inline-flex items-center justify-center min-h-[38px] px-2.5 rounded-xl border border-[#DCE6E1] text-[#64748B] hover:text-[#DC2626] hover:border-[#DC2626]/35"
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
        page={letterPage}
        totalPages={letterTotalPages}
        totalItems={letterTotalItems}
        pageSize={10}
        itemLabel="pengajuan surat"
        onPageChange={setLetterPage}
      />

      {/* Printable Official Letter View (Rendered when user prints from preview) */}
      {printTarget && (
        <div className="print-only hidden print-report bg-white text-black p-6">
          <div className="border-b-2 border-black pb-3 text-center space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-widest">PENGURUS RUKUN TETANGGA</p>
            <h1 className="text-lg font-extrabold uppercase">{printTarget.tenantName}</h1>
            <p className="text-xs">
              {[printTarget.tenantAddress, printTarget.tenantDistrict, printTarget.tenantCity]
                .filter(Boolean)
                .join(' · ') || 'Sekretariat RT/RW'}
            </p>
          </div>
          <div className="text-center my-5">
            <h2 className="text-base font-bold underline uppercase">{printTarget.formalTitle}</h2>
            <p className="text-xs font-mono mt-1">Nomor: {printTarget.letterNumber}</p>
          </div>
          <div className="text-sm leading-relaxed space-y-3">
            <p>
              Yang bertanda tangan di bawah ini Pengurus <strong>{printTarget.tenantName}</strong> menerangkan
              dengan sebenarnya bahwa:
            </p>
            <table className="w-full text-sm my-3">
              <tbody>
                <tr>
                  <td className="py-1 w-40">Nama Lengkap</td>
                  <td className="py-1 font-semibold">: {printTarget.applicantName}</td>
                </tr>
                {printTarget.applicantNik && (
                  <tr>
                    <td className="py-1">NIK</td>
                    <td className="py-1 font-mono">: {printTarget.applicantNik}</td>
                  </tr>
                )}
                {printTarget.houseCode && (
                  <tr>
                    <td className="py-1">Blok / No. Rumah</td>
                    <td className="py-1">: {printTarget.houseCode}</td>
                  </tr>
                )}
                <tr>
                  <td className="py-1 align-top">Keperluan</td>
                  <td className="py-1">: {printTarget.purpose}</td>
                </tr>
              </tbody>
            </table>
            <p>
              Adalah benar warga yang berdomisili di lingkungan <strong>{printTarget.tenantName}</strong>. Demikian
              surat pengantar ini diterbitkan untuk dipergunakan sebagaimana mestinya.
            </p>
          </div>
          <div className="mt-10 flex items-end justify-between gap-6">
            <div className="text-center space-y-1">
              {printTarget.verifyCode && (
                <QRCodeSVG value={verifyUrlFor(printTarget.verifyCode)} size={96} level="M" />
              )}
              <p className="text-[10px] font-mono">Verifikasi: {printTarget.verifyCode}</p>
            </div>
            <div className="text-center min-w-[200px] space-y-12">
              <div>
                <p className="text-xs">
                  {printTarget.tenantCity || 'Sekretariat'},{' '}
                  {formatDateId(printTarget.approvedAt || printTarget.createdAt)}
                </p>
                <p className="text-xs font-bold mt-0.5">Pengurus {printTarget.tenantName}</p>
              </div>
              <div>
                <p className="text-sm font-bold underline">{printTarget.approvedByName || 'Ketua RT'}</p>
                <p className="text-[10px]">Ditandatangani secara elektronik melalui RuangRT</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Ajukan Surat */}
      <Modal
        open={createOpen}
        title="Ajukan Surat Pengantar RT"
        subtitle="Isi data pemohon dan keperluan surat. Setelah disetujui pengurus, PDF resmi + QR verifikasi langsung tersedia."
        onClose={() => {
          setCreateOpen(false);
          setError(null);
        }}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-3.5 py-2.5 text-xs text-[#991B1B]">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Jenis Surat</label>
            <select
              value={form.letterType}
              onChange={(e) => setForm((p) => ({ ...p, letterType: e.target.value }))}
              className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] bg-white text-sm"
            >
              {LETTER_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Nama Pemohon</label>
              <input
                type="text"
                required
                value={form.applicantName}
                onChange={(e) => setForm((p) => ({ ...p, applicantName: e.target.value }))}
                placeholder="Nama sesuai KTP"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">Blok / No. Rumah</label>
              <input
                type="text"
                value={form.houseCode}
                onChange={(e) => setForm((p) => ({ ...p, houseCode: e.target.value }))}
                placeholder="Contoh: A-04"
                className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">NIK (Opsional)</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={20}
              value={form.applicantNik}
              onChange={(e) => setForm((p) => ({ ...p, applicantNik: e.target.value.replace(/\D/g, '') }))}
              placeholder="16 digit NIK (otomatis terisi jika sudah tercatat)"
              className="w-full h-10 px-3 rounded-xl border border-[#DCE6E1] text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Keperluan Surat</label>
            <textarea
              rows={3}
              required
              minLength={4}
              value={form.purpose}
              onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))}
              placeholder="Contoh: Pengurusan perpanjangan KTP elektronik di Kelurahan..."
              className="w-full p-3 rounded-xl border border-[#DCE6E1] text-sm"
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
            <button type="submit" disabled={busy} className="rukunin-btn-primary min-h-[40px] px-5 text-xs">
              {busy ? 'Mengirim...' : 'Kirim Pengajuan'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Preview & Cetak PDF */}
      <Modal
        open={Boolean(printTarget)}
        title="Pratinjau Surat Pengantar Resmi"
        subtitle={printTarget?.letterNumber ? `Nomor: ${printTarget.letterNumber}` : undefined}
        onClose={() => setPrintTarget(null)}
        maxWidth="max-w-2xl"
      >
        {printTarget && (
          <div className="space-y-4">
            {/* Realistic A4 Formal Indonesian RT Paper Preview */}
            <div
              className="rukunin-paper-sheet rounded-lg border border-[#CBD5E1] bg-white p-6 sm:p-8 text-[#000000] shadow-sm space-y-4 max-h-[64vh] overflow-y-auto"
              style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
            >
              {/* Classic Double-Rule Kop Surat */}
              <div className="flex items-center justify-center gap-3 pb-2.5 border-b-[3px] border-black relative">
                <div className="absolute left-0 right-0 -bottom-[6px] border-b border-black" />
                {printTarget.tenantLogoUrl && (
                  <img
                    src={printTarget.tenantLogoUrl}
                    alt={`Logo ${printTarget.tenantName}`}
                    className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
                  />
                )}
                <div className="flex-1 text-center min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-black">
                    PENGURUS RUKUN TETANGGA / RUKUN WARGA
                  </p>
                  <h3 className="text-base sm:text-lg font-bold uppercase tracking-wide text-black mt-0.5">
                    {printTarget.tenantName}
                  </h3>
                  <p className="text-[11px] text-black/85">
                    Sekretariat:{' '}
                    {[printTarget.tenantAddress, printTarget.tenantDistrict, printTarget.tenantCity]
                      .filter(Boolean)
                      .join(', ') || 'Sekretariat Pengurus RT/RW'}
                  </p>
                </div>
                {printTarget.tenantLogoUrl && <div className="w-12 sm:w-14 shrink-0" />}
              </div>

              {/* Centered Formal Title & Letter Number */}
              <div className="text-center pt-2">
                <p className="inline-block text-sm font-bold uppercase tracking-wide border-b border-black pb-0.5 text-black">
                  {printTarget.formalTitle}
                </p>
                <p className="text-xs text-black mt-1">
                  Nomor : {printTarget.letterNumber}
                </p>
              </div>

              {/* Formal Body */}
              <div className="text-xs sm:text-[13px] leading-relaxed space-y-2.5 text-black">
                <p className="text-justify indent-7">
                  Yang bertanda tangan di bawah ini Pengurus <strong>{printTarget.tenantName}</strong> menerangkan
                  dengan sebenarnya bahwa:
                </p>

                <table className="w-full text-xs sm:text-[13px] ml-4 sm:ml-6">
                  <tbody>
                    <tr>
                      <td className="py-0.5 w-32 align-top">Nama Lengkap</td>
                      <td className="py-0.5 w-4 align-top">:</td>
                      <td className="py-0.5 font-bold">{printTarget.applicantName}</td>
                    </tr>
                    {printTarget.applicantNik && (
                      <tr>
                        <td className="py-0.5 align-top">NIK</td>
                        <td className="py-0.5 align-top">:</td>
                        <td className="py-0.5">{printTarget.applicantNik}</td>
                      </tr>
                    )}
                    {printTarget.houseCode && (
                      <tr>
                        <td className="py-0.5 align-top">Alamat / Blok</td>
                        <td className="py-0.5 align-top">:</td>
                        <td className="py-0.5">
                          Rumah {printTarget.houseCode}, {printTarget.tenantName}
                        </td>
                      </tr>
                    )}
                    <tr>
                      <td className="py-0.5 align-top">Keperluan</td>
                      <td className="py-0.5 align-top">:</td>
                      <td className="py-0.5">{printTarget.purpose}</td>
                    </tr>
                  </tbody>
                </table>

                <p className="text-justify indent-7">
                  Berdasarkan catatan administrasi kependudukan kami, yang bersangkutan adalah benar warga yang
                  bertempat tinggal/berdomisili di lingkungan <strong>{printTarget.tenantName}</strong>.
                </p>
                <p className="text-justify indent-7">
                  Demikian surat ini kami buat dengan sebenarnya agar dapat dipergunakan sebagaimana mestinya.
                </p>
              </div>

              {/* Formal Signature + Clean Bottom-Left QR */}
              <div className="pt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
                <div className="space-y-1">
                  {printTarget.verifyCode && (
                    <div ref={qrPrintContainerRef} className="inline-block bg-white">
                      <QRCodeSVG value={verifyUrlFor(printTarget.verifyCode)} size={68} level="M" />
                    </div>
                  )}
                  <p className="text-[10px] text-black/80 leading-snug">
                    Kode Verifikasi: <strong className="font-mono">{printTarget.verifyCode}</strong>
                  </p>
                </div>

                <div className="sm:text-center min-w-[190px] text-xs text-black">
                  <p>
                    {printTarget.tenantCity || 'Sekretariat RT'},{' '}
                    {formatDateId(printTarget.approvedAt || printTarget.createdAt)}
                  </p>
                  <p className="font-bold mt-0.5">Ketua {printTarget.tenantName},</p>
                  <div className="h-14 flex items-center justify-center my-1">
                    {printTarget.approvedSignatureUrl && (
                      <img
                        src={printTarget.approvedSignatureUrl}
                        alt="Tanda tangan Ketua RT"
                        className="max-h-12 max-w-[150px] object-contain mix-blend-multiply"
                      />
                    )}
                  </div>
                  <p className="inline-block font-bold border-b border-black px-2">
                    {printTarget.approvedByName || 'Ketua RT'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {printTarget.verifyCode && (
                <a
                  href={`/verifikasi-surat/${printTarget.verifyCode}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rukunin-btn-outline min-h-[40px] px-4 text-xs"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2E765D]" />
                  <span>Cek Halaman Verifikasi</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => handlePrintOfficialLetter(printTarget)}
                className="rukunin-btn-primary min-h-[40px] px-5 text-xs"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / Simpan PDF Resmi</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Tolak */}
      <Modal
        open={Boolean(rejectTarget)}
        title="Tolak Pengajuan Surat"
        onClose={() => setRejectTarget(null)}
      >
        <form onSubmit={handleReject} className="space-y-4">
          <p className="text-xs text-[#52605A]">
            Pemohon: <strong className="text-[#173C35]">{rejectTarget?.applicantName}</strong> ({rejectTarget?.letterTypeLabel})
          </p>
          <div>
            <label className="block text-xs font-semibold text-[#202925] mb-1">Alasan Penolakan</label>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Mohon lengkapi NIK dan keterangan keperluan yang lebih spesifik."
              className="w-full p-3 rounded-xl border border-[#DCE6E1] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rukunin-btn-outline min-h-[40px] px-4 text-xs"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rukunin-btn-danger min-h-[40px] px-4 text-xs"
            >
              Konfirmasi Tolak
            </button>
          </div>
        </form>
      </Modal>

      <SignatureModal open={signatureModalOpen} onClose={() => setSignatureModalOpen(false)} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Pengajuan Surat?"
        description={`Pengajuan ${deleteTarget?.letterTypeLabel ?? ''} atas nama ${deleteTarget?.applicantName ?? ''} akan dihapus permanen.`}
        confirmLabel="Ya, Hapus"
        danger
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
