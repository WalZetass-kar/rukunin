import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, FilePlus2, MessageCircle, Pencil, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { formatDateId } from '../lib/format.ts';
import { TablePageSkeleton } from './Skeletons.tsx';
import { ConfirmDialog, EmptyState, FloatingToast, Modal, MoneyDisplay, PaginationBar, StatusLabel, usePagination } from './UIPrimitives.tsx';

interface FeeTypeItem {
  id: string;
  name: string;
  amount: string;
  frequency: string;
  dueDay: number | null;
  cashAccountName: string;
  isActive: boolean;
}

interface InvoiceItem {
  id: string;
  householdId: string;
  houseCode: string;
  feeTypeId: string;
  feeNameSnapshot: string;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  amount: string;
  paidAmount: string;
  status: string;
  cancelReason: string | null;
  primaryPhone?: string | null;
  primaryResidentName?: string | null;
}

const INVOICE_STATUS_OPTIONS = [
  { id: 'all', label: 'Semua Status' },
  { id: 'unpaid', label: 'Belum Bayar' },
  { id: 'partially_paid', label: 'Dibayar Sebagian' },
  { id: 'overdue', label: 'Terlambat' },
  { id: 'paid', label: 'Lunas' },
  { id: 'cancelled', label: 'Dibatalkan' },
];

export const InvoicesView: React.FC<{ role: string }> = ({ role }) => {
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [feeTypes, setFeeTypes] = useState<FeeTypeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [draftStatus, setDraftStatus] = useState('all');
  const [draftPeriod, setDraftPeriod] = useState('all');

  const [showGenerate, setShowGenerate] = useState(false);
  const [selectedFeeId, setSelectedFeeId] = useState('');
  const [yearMonth, setYearMonth] = useState('2026-12');
  const [confirmGenerateOpen, setConfirmGenerateOpen] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [cancelTarget, setCancelTarget] = useState<InvoiceItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const [editTarget, setEditTarget] = useState<InvoiceItem | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editing, setEditing] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<InvoiceItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = role === 'rt_chair' || role === 'treasurer';

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [invRes, feeRes] = await Promise.all([
        apiJson<{ invoices: InvoiceItem[] }>('/api/v1/invoices'),
        apiJson<{ feeTypes: FeeTypeItem[] }>('/api/v1/fee-types'),
      ]);
      setInvoices(invRes.invoices);
      setFeeTypes(feeRes.feeTypes.filter((f) => f.isActive));
      if (!selectedFeeId && feeRes.feeTypes.length > 0) {
        setSelectedFeeId(feeRes.feeTypes[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar tagihan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const periods = useMemo(() => {
    const set = new Set(invoices.map((i) => i.periodLabel));
    return Array.from(set);
  }, [invoices]);

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (periodFilter !== 'all' && inv.periodLabel !== periodFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const selectedFee = feeTypes.find((f) => f.id === selectedFeeId);

  if (showGenerate) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowGenerate(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Tagihan</span>
          </button>
          <div>
            <h1 className="text-lg font-bold text-[#173C35] tracking-tight">Terbitkan Tagihan Periode</h1>
            <p className="text-xs text-[#64748B]">
              Sistem mencegah duplikasi tagihan pada rumah, jenis iuran, dan periode yang sama.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmGenerateOpen(true);
          }}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl"
        >
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Jenis Iuran *</label>
            <select
              required
              value={selectedFeeId}
              onChange={(e) => setSelectedFeeId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
            >
              {feeTypes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} — Rp {Number(f.amount).toLocaleString('id-ID')} ({f.cashAccountName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Bulan Periode *</label>
            <input
              type="month"
              required
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowGenerate(false)}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={generating || feeTypes.length === 0}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46]"
            >
              Terbitkan Sekarang
            </button>
          </div>
        </form>

        <ConfirmDialog
          open={confirmGenerateOpen}
          title="Konfirmasi Penerbitan Tagihan Massal"
          description={`Tagihan "${selectedFee?.name ?? 'Iuran'}" (Rp ${Number(selectedFee?.amount ?? 0).toLocaleString('id-ID')}) untuk periode ${yearMonth} akan diterbitkan ke seluruh rumah berstatus dihuni yang belum memiliki tagihan periode ini.`}
          confirmLabel="Ya, Terbitkan Tagihan"
          loading={generating}
          onConfirm={handleGenerateConfirmed}
          onCancel={() => setConfirmGenerateOpen(false)}
        />
      </div>
    );
  }

  if (editTarget) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setEditTarget(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Tagihan</span>
          </button>
          <div>
            <h1 className="text-lg font-bold text-[#173C35] tracking-tight">
              Edit Tagihan {editTarget.houseCode}
            </h1>
            <p className="text-xs text-[#64748B]">
              {editTarget.feeNameSnapshot} · {editTarget.periodLabel}
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleSaveEdit} className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl">
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Nominal Tagihan (Rp) *</label>
            <input
              type="number"
              required
              min={1}
              value={editAmount}
              onChange={(e) => setEditAmount(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Tanggal Jatuh Tempo *</label>
            <input
              type="date"
              required
              value={editDueDate}
              onChange={(e) => setEditDueDate(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={editing}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46]"
            >
              {editing ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
        inv.houseCode.toLowerCase().includes(q) ||
        inv.feeNameSnapshot.toLowerCase().includes(q) ||
        inv.periodLabel.toLowerCase().includes(q)
      );
    });
  }, [invoices, statusFilter, periodFilter, search]);

  const {
    page: invPage,
    setPage: setInvPage,
    totalPages: invTotalPages,
    totalItems: invTotalItems,
    pageItems: pagedInvoices,
  } = usePagination(filtered, 10);

  useEffect(() => {
    setInvPage(1);
  }, [statusFilter, periodFilter, search, setInvPage]);

  const openFilterModal = () => {
    setDraftStatus(statusFilter);
    setDraftPeriod(periodFilter);
    setShowFilterModal(true);
  };

  const applyFilters = () => {
    setStatusFilter(draftStatus);
    setPeriodFilter(draftPeriod);
    setShowFilterModal(false);
  };

  const resetFilters = () => {
    setStatusFilter('all');
    setPeriodFilter('all');
    setDraftStatus('all');
    setDraftPeriod('all');
    setShowFilterModal(false);
  };

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (periodFilter !== 'all' ? 1 : 0);

  const selectedFee = feeTypes.find((f) => f.id === selectedFeeId);

  const handleGenerateConfirmed = async () => {
    if (!selectedFeeId || !yearMonth) return;
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const [yStr, mStr] = yearMonth.split('-');
      const year = Number(yStr);
      const month = Number(mStr);
      const lastDay = new Date(year, month, 0).getDate();
      const dueDay = Math.min(lastDay, selectedFee?.dueDay ?? 10);

      const periodStart = `${yStr}-${mStr}-01`;
      const periodEnd = `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
      const dueDate = `${yStr}-${mStr}-${String(dueDay).padStart(2, '0')}`;
      const periodLabel = new Date(year, month - 1, 1).toLocaleDateString('id-ID', {
        month: 'short',
        year: 'numeric',
      });

      const res = await apiJson<{ createdCount: number; skippedDuplicates: number }>(
        '/api/v1/invoices/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            feeTypeId: selectedFeeId,
            periodLabel,
            periodStart,
            periodEnd,
            dueDate,
          }),
        },
      );

      setNotice(
        `Berhasil menerbitkan ${res.createdCount} tagihan baru (${res.skippedDuplicates} rumah dilewati karena tagihan periode yang sama sudah ada).`,
      );
      setConfirmGenerateOpen(false);
      setShowGenerate(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menerbitkan tagihan.');
      setConfirmGenerateOpen(false);
    } finally {
      setGenerating(false);
    }
  };

  const handleCancelInvoice = async (reason?: string) => {
    if (!cancelTarget || !reason) return;
    setCancelling(true);
    setError(null);
    try {
      await apiJson(`/api/v1/invoices/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setCancelTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membatalkan tagihan.');
    } finally {
      setCancelling(false);
    }
  };

  const openEditInvoice = (inv: InvoiceItem) => {
    setEditTarget(inv);
    setEditAmount(String(Number(inv.amount)));
    setEditDueDate(inv.dueDate.slice(0, 10));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditing(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/invoices/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          amount: Number(editAmount),
          dueDate: editDueDate,
        }),
      });
      setEditTarget(null);
      setNotice('Tagihan berhasil diperbarui.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui tagihan.');
    } finally {
      setEditing(false);
    }
  };

  const handleDeleteInvoice = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/invoices/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      setNotice('Tagihan berhasil dihapus.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus tagihan.');
    } finally {
      setDeleting(false);
    }
  };

  const handleWhatsAppReminder = (inv: InvoiceItem) => {
    const rawDigits = (inv.primaryPhone ?? '').replace(/\D/g, '');
    const waNumber = rawDigits.startsWith('0')
      ? `62${rawDigits.slice(1)}`
      : rawDigits.startsWith('62')
        ? rawDigits
        : rawDigits
          ? `62${rawDigits}`
          : '';
    if (!waNumber || waNumber.length < 9) {
      setError(`Nomor WhatsApp penanggung jawab rumah ${inv.houseCode} belum diisi di Data Warga.`);
      return;
    }
    const remaining = Math.max(0, Number(inv.amount) - Number(inv.paidAmount));
    const message = [
      `Halo ${inv.primaryResidentName || `Warga ${inv.houseCode}`},`,
      `Mengingatkan tagihan iuran RT *${inv.feeNameSnapshot}* (${inv.periodLabel}):`,
      `• Rumah: ${inv.houseCode}`,
      `• Sisa Tagihan: Rp ${remaining.toLocaleString('id-ID')}`,
      `• Jatuh Tempo: ${formatDateId(inv.dueDate)}`,
      '',
      'Pembayaran dapat dilakukan lewat portal RuangRT atau ke pengurus RT. Terima kasih.',
    ].join('\n');
    window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  };

  if (showGenerate) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowGenerate(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Tagihan</span>
          </button>
          <div>
            <h1 className="text-lg font-bold text-[#173C35] tracking-tight">Terbitkan Tagihan Periode</h1>
            <p className="text-xs text-[#64748B]">
              Sistem mencegah duplikasi tagihan pada rumah, jenis iuran, dan periode yang sama.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmGenerateOpen(true);
          }}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl"
        >
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Jenis Iuran *</label>
            <select
              required
              value={selectedFeeId}
              onChange={(e) => setSelectedFeeId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
            >
              {feeTypes.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} — Rp {Number(f.amount).toLocaleString('id-ID')} ({f.cashAccountName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Bulan Periode *</label>
            <input
              type="month"
              required
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowGenerate(false)}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={generating || feeTypes.length === 0}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46]"
            >
              Terbitkan Sekarang
            </button>
          </div>
        </form>

        <ConfirmDialog
          open={confirmGenerateOpen}
          title="Konfirmasi Penerbitan Tagihan Massal"
          description={`Tagihan "${selectedFee?.name ?? 'Iuran'}" (Rp ${Number(selectedFee?.amount ?? 0).toLocaleString('id-ID')}) untuk periode ${yearMonth} akan diterbitkan ke seluruh rumah berstatus dihuni yang belum memiliki tagihan periode ini.`}
          confirmLabel="Ya, Terbitkan Tagihan"
          loading={generating}
          onConfirm={handleGenerateConfirmed}
          onCancel={() => setConfirmGenerateOpen(false)}
        />
      </div>
    );
  }

  if (editTarget) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setEditTarget(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Tagihan</span>
          </button>
          <div>
            <h1 className="text-lg font-bold text-[#173C35] tracking-tight">
              Edit Tagihan {editTarget.houseCode}
            </h1>
            <p className="text-xs text-[#64748B]">
              {editTarget.feeNameSnapshot} · {editTarget.periodLabel}
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleSaveEdit} className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl">
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Nominal Tagihan (Rp) *</label>
            <input
              type="number"
              required
              min={1}
              value={editAmount}
              onChange={(e) => setEditAmount(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Tanggal Jatuh Tempo *</label>
            <input
              type="date"
              required
              value={editDueDate}
              onChange={(e) => setEditDueDate(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={editing}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46]"
            >
              {editing ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">Tagihan Iuran</h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Nominal tagihan tersimpan sebagai snapshot saat diterbitkan sehingga perubahan tarif tidak mengubah tagihan lama.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setShowGenerate(true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#173C35] px-4 py-2 text-sm font-medium text-white hover:bg-[#1f4f46] transition-colors whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Terbitkan Tagihan Periode</span>
          </button>
        )}
      </div>

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />
      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Compact Single-Row Search & Filter Trigger */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari rumah, iuran, atau periode..."
            className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={openFilterModal}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeFilterCount > 0
              ? 'border-[#173C35] bg-[#173C35]/5 text-[#173C35]'
              : 'border-[#E2E8F0] bg-white text-[#1F2937] hover:bg-[#F5F7F4]'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
        </button>
      </div>

      {/* Compact Active Filter Summary */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs">
          <span className="text-[#475569]">
            Menampilkan <strong className="text-[#173C35] font-mono-tabular">{filtered.length}</strong> tagihan ·{' '}
            <strong className="text-[#173C35]">
              {[
                statusFilter !== 'all'
                  ? INVOICE_STATUS_OPTIONS.find((s) => s.id === statusFilter)?.label
                  : null,
                periodFilter !== 'all' ? `Periode ${periodFilter}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </strong>
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="font-medium text-[#2E765D] hover:underline"
          >
            Reset Filter
          </button>
        </div>
      )}

      {loading ? (
        <TablePageSkeleton rows={6} withSummaryCards label="Memuat daftar tagihan..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada tagihan ditemukan"
          description={
            activeFilterCount > 0 || search.trim()
              ? 'Tidak ada tagihan yang cocok dengan filter atau kata kunci saat ini.'
              : 'Terbitkan tagihan untuk periode berjalan berdasarkan jenis iuran aktif.'
          }
          actionLabel={
            activeFilterCount > 0
              ? 'Reset Filter'
              : canManage
                ? 'Terbitkan Tagihan'
                : undefined
          }
          onAction={
            activeFilterCount > 0
              ? resetFilters
              : canManage
                ? () => setShowGenerate(true)
                : undefined
          }
        />
      ) : (
        <>
          <div className="hidden md:block rukunin-table-wrap">
            <div className="overflow-x-auto">
              <table className="rukunin-table min-w-[780px]">
                <thead>
                  <tr>
                    <th className="w-[104px]">Rumah</th>
                    <th>Jenis Iuran · Periode</th>
                    <th className="w-[130px]">Jatuh Tempo</th>
                    <th className="w-[136px] text-right">Tagihan</th>
                    <th className="w-[136px] text-right">Terbayar</th>
                    <th className="w-[140px]">Status</th>
                    {canManage && <th className="w-[210px] text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {pagedInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="font-semibold text-[#173C35] whitespace-nowrap">{inv.houseCode}</td>
                      <td>
                        <span className="font-medium text-[#1F2937]">{inv.feeNameSnapshot}</span>
                        <span className="text-[#64748B]"> · {inv.periodLabel}</span>
                      </td>
                      <td className="text-xs text-[#52605A] whitespace-nowrap">{formatDateId(inv.dueDate)}</td>
                      <td className="text-right font-medium text-[#202925] whitespace-nowrap">
                        <MoneyDisplay amount={inv.amount} />
                      </td>
                      <td className="text-right font-medium whitespace-nowrap">
                        <MoneyDisplay amount={inv.paidAmount} className="text-[#2E765D]" />
                      </td>
                      <td className="whitespace-nowrap">
                        <StatusLabel status={inv.status} />
                      </td>
                      {canManage && (
                        <td className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            {inv.status !== 'paid' && inv.status !== 'cancelled' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleWhatsAppReminder(inv)}
                                  title="Kirim pengingat tagihan via WhatsApp"
                                  className="inline-flex items-center gap-1 rounded-md border border-[#2E765D]/30 px-2 py-1 text-xs font-medium text-[#2E765D] hover:bg-[#2E765D]/10 whitespace-nowrap"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WA</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditInvoice(inv)}
                                  title="Edit nominal atau jatuh tempo"
                                  className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] px-2 py-1 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] whitespace-nowrap"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Edit</span>
                                </button>
                              </>
                            )}
                            {inv.status !== 'cancelled' && Number(inv.paidAmount) === 0 && (
                              <button
                                type="button"
                                onClick={() => setCancelTarget(inv)}
                                className="text-xs font-medium text-[#B45309] hover:underline whitespace-nowrap px-1"
                              >
                                Batalkan
                              </button>
                            )}
                            {Number(inv.paidAmount) === 0 && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(inv)}
                                title="Hapus tagihan"
                                className="inline-flex items-center gap-1 rounded-md border border-[#DC2626]/30 px-2 py-1 text-xs font-medium text-[#DC2626] hover:bg-red-50 whitespace-nowrap"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {pagedInvoices.map((inv) => (
              <div key={inv.id} className="rukunin-card-interactive rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#173C35]">
                      {inv.houseCode} · {inv.feeNameSnapshot}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {inv.periodLabel} · Tempo {formatDateId(inv.dueDate)}
                    </p>
                  </div>
                  <StatusLabel status={inv.status} />
                </div>
                <div className="mt-3 pt-2.5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#64748B]">
                    Terbayar <MoneyDisplay amount={inv.paidAmount} /> dari <MoneyDisplay amount={inv.amount} />
                  </span>
                  {canManage && (
                    <div className="flex items-center gap-2 flex-wrap">
                      {inv.status !== 'paid' && inv.status !== 'cancelled' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleWhatsAppReminder(inv)}
                            className="inline-flex items-center gap-1 font-medium text-[#2E765D]"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Tagih WA</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditInvoice(inv)}
                            className="font-medium text-[#173C35]"
                          >
                            Edit
                          </button>
                        </>
                      )}
                      {inv.status !== 'cancelled' && Number(inv.paidAmount) === 0 && (
                        <button
                          type="button"
                          onClick={() => setCancelTarget(inv)}
                          className="font-medium text-[#B45309]"
                        >
                          Batalkan
                        </button>
                      )}
                      {Number(inv.paidAmount) === 0 && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(inv)}
                          className="font-medium text-[#DC2626]"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <PaginationBar
            page={invPage}
            totalPages={invTotalPages}
            totalItems={invTotalItems}
            pageSize={10}
            itemLabel="tagihan"
            onPageChange={setInvPage}
          />
        </>
      )}

      {/* Filter Popup */}
      <Modal
        open={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        title="Filter Tagihan Iuran"
        subtitle="Pilih status atau periode tagihan untuk menyaring daftar."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-2">Status Tagihan</label>
            <div className="grid grid-cols-2 gap-2">
              {INVOICE_STATUS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraftStatus(opt.id)}
                  className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors ${
                    draftStatus === opt.id
                      ? 'border-[#173C35] bg-[#173C35] text-white'
                      : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F5F7F4]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1.5">Periode Tagihan</label>
            <select
              value={draftPeriod}
              onChange={(e) => setDraftPeriod(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#1F2937] focus:border-[#2E765D] focus:outline-none"
            >
              <option value="all">Semua Periode</option>
              {periods.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F5F7F4]"
            >
              Reset Filter
            </button>
            <button
              type="button"
              onClick={applyFilters}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-medium hover:bg-[#1f4f46]"
            >
              Terapkan Filter
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Tagihan Permanen?"
        description={
          deleteTarget
            ? `Tagihan ${deleteTarget.feeNameSnapshot} (${deleteTarget.periodLabel}) untuk rumah ${deleteTarget.houseCode} akan dihapus permanen.`
            : ''
        }
        confirmLabel="Ya, Hapus Tagihan"
        danger
        loading={deleting}
        onConfirm={handleDeleteInvoice}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Batalkan Tagihan Iuran?"
        description={
          cancelTarget
            ? `Tagihan ${cancelTarget.feeNameSnapshot} (${cancelTarget.periodLabel}) untuk rumah ${cancelTarget.houseCode} akan dibatalkan dan dicatat pada log audit.`
            : ''
        }
        confirmLabel="Ya, Batalkan Tagihan"
        requireReason
        danger
        loading={cancelling}
        onConfirm={handleCancelInvoice}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
};
