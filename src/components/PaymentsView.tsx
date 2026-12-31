import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Image as ImageIcon, Plus, QrCode, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { CHANNEL_LABELS, formatDateTimeId } from '../lib/format.ts';
import { QrisSettingsCard } from './QrisSettingsCard.tsx';
import { TablePageSkeleton } from './Skeletons.tsx';
import { ConfirmDialog, EmptyState, Modal, MoneyDisplay, PaginationBar, StatusLabel, usePagination } from './UIPrimitives.tsx';

const PAYMENT_STATUS_OPTIONS = [
  { id: 'all', label: 'Semua Status' },
  { id: 'pending', label: 'Menunggu Verifikasi' },
  { id: 'verified', label: 'Terverifikasi' },
  { id: 'rejected', label: 'Ditolak' },
  { id: 'reversed', label: 'Reversal' },
];

const PAYMENT_CHANNEL_OPTIONS = [
  { id: 'all', label: 'Semua Kanal' },
  { id: 'cash', label: 'Tunai' },
  { id: 'bank_transfer', label: 'Transfer Bank' },
  { id: 'qris_manual', label: 'QRIS / Referensi Manual' },
  { id: 'other', label: 'Lainnya' },
];

interface PaymentItem {
  id: string;
  householdId: string;
  houseCode: string;
  amount: string;
  channel: string;
  referenceNumber: string | null;
  proofLabel: string | null;
  proofDataUrl?: string | null;
  status: string;
  paidAt: string;
  rejectionReason: string | null;
  reversalReason: string | null;
  note: string | null;
  allocations: Array<{
    invoiceId: string;
    amount: string;
    feeName: string;
    periodLabel: string;
  }>;
}

interface HouseholdOption {
  id: string;
  houseCode: string;
}

interface InvoiceOption {
  id: string;
  householdId: string;
  feeNameSnapshot: string;
  periodLabel: string;
  amount: string;
  paidAmount: string;
  status: string;
}

export const PaymentsView: React.FC<{ role: string }> = ({ role }) => {
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [households, setHouseholds] = useState<HouseholdOption[]>([]);
  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [previewProofUrl, setPreviewProofUrl] = useState<string | null>(null);
  const [showQrisModal, setShowQrisModal] = useState(false);
  const [channelFilter, setChannelFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [draftStatus, setDraftStatus] = useState('all');
  const [draftChannel, setDraftChannel] = useState('all');

  const [showRecord, setShowRecord] = useState(false);
  const [selectedHouseId, setSelectedHouseId] = useState('');
  const [channel, setChannel] = useState('cash');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [proofLabel, setProofLabel] = useState('');
  const [note, setNote] = useState('');
  const [autoVerify, setAutoVerify] = useState(true);
  const [allocInputs, setAllocInputs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [pendingRecordConfirm, setPendingRecordConfirm] = useState(false);

  const [actionDialog, setActionDialog] = useState<{
    type: 'verify' | 'reject' | 'reverse';
    payment: PaymentItem;
  } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const canVerifyOrReverse = role === 'rt_chair' || role === 'treasurer';

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [pmtRes, hhRes, invRes] = await Promise.all([
        apiJson<{ payments: PaymentItem[] }>('/api/v1/payments'),
        apiJson<{ households: HouseholdOption[] }>('/api/v1/households'),
        apiJson<{ invoices: InvoiceOption[] }>('/api/v1/invoices'),
      ]);
      setPayments(pmtRes.payments);
      setHouseholds(hhRes.households);
      setInvoices(invRes.invoices);
      if (!selectedHouseId && hhRes.households.length > 0) {
        setSelectedHouseId(hhRes.households[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data pembayaran.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const houseUnpaidInvoices = useMemo(() => {
    return invoices.filter(
      (i) =>
        i.householdId === selectedHouseId &&
        i.status !== 'paid' &&
        i.status !== 'cancelled' &&
        Number(i.amount) > Number(i.paidAmount),
    );
  }, [invoices, selectedHouseId]);

  const totalAllocated = useMemo(() => {
    return Object.entries(allocInputs).reduce((sum, [invId, val]) => {
      if (!houseUnpaidInvoices.some((i) => i.id === invId)) return sum;
      const num = Number(val);
      return sum + (Number.isFinite(num) && num > 0 ? num : 0);
    }, 0);
  }, [allocInputs, houseUnpaidInvoices]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (channelFilter !== 'all' && p.channel !== channelFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        p.houseCode.toLowerCase().includes(q) ||
        (p.referenceNumber ?? '').toLowerCase().includes(q) ||
        (p.proofLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [payments, statusFilter, channelFilter, search]);

  const {
    page: payPage,
    setPage: setPayPage,
    totalPages: payTotalPages,
    totalItems: payTotalItems,
    pageItems: pagedPayments,
  } = usePagination(filteredPayments, 10);

  useEffect(() => {
    setPayPage(1);
  }, [statusFilter, channelFilter, search, setPayPage]);

  const openFilterModal = () => {
    setDraftStatus(statusFilter);
    setDraftChannel(channelFilter);
    setShowFilterModal(true);
  };

  const applyFilters = () => {
    setStatusFilter(draftStatus);
    setChannelFilter(draftChannel);
    setShowFilterModal(false);
  };

  const resetFilters = () => {
    setStatusFilter('all');
    setChannelFilter('all');
    setDraftStatus('all');
    setDraftChannel('all');
    setShowFilterModal(false);
  };

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (channelFilter !== 'all' ? 1 : 0);

  const toggleInvoiceAllocation = (inv: InvoiceOption, checked: boolean) => {
    const remaining = Math.max(0, Number(inv.amount) - Number(inv.paidAmount));
    setAllocInputs((prev) => {
      const copy = { ...prev };
      if (checked) copy[inv.id] = String(remaining);
      else delete copy[inv.id];
      return copy;
    });
  };

  const handleRequestRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const allocations = Object.entries(allocInputs)
      .filter(([invId, val]) => houseUnpaidInvoices.some((i) => i.id === invId) && Number(val) > 0)
      .map(([invoiceId, val]) => ({ invoiceId, amount: Number(val).toFixed(2) }));

    if (allocations.length === 0) {
      setError('Pilih minimal satu tagihan untuk dialokasikan.');
      return;
    }
    setPendingRecordConfirm(true);
  };

  const executeRecordPayment = async () => {
    setError(null);
    const allocations = Object.entries(allocInputs)
      .filter(([invId, val]) => houseUnpaidInvoices.some((i) => i.id === invId) && Number(val) > 0)
      .map(([invoiceId, val]) => ({ invoiceId, amount: Number(val).toFixed(2) }));

    if (allocations.length === 0) {
      setPendingRecordConfirm(false);
      setError('Pilih minimal satu tagihan untuk dialokasikan.');
      return;
    }

    setSaving(true);
    try {
      const idempotencyKey = `pmt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      await apiJson('/api/v1/payments', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          householdId: selectedHouseId,
          amount: totalAllocated.toFixed(2),
          channel,
          referenceNumber: referenceNumber.trim() || null,
          proofLabel: proofLabel.trim() || null,
          note: note.trim() || null,
          autoVerify: canVerifyOrReverse ? autoVerify : false,
          allocations,
        }),
      });
      setPendingRecordConfirm(false);
      setShowRecord(false);
      setAllocInputs({});
      setReferenceNumber('');
      setProofLabel('');
      setNote('');
      await loadData();
    } catch (err) {
      setPendingRecordConfirm(false);
      setError(err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmAction = async (reason?: string) => {
    if (!actionDialog) return;
    if (actionDialog.type !== 'verify' && !reason) return;
    setActionLoading(true);
    setError(null);
    try {
      if (actionDialog.type === 'verify') {
        await apiJson(`/api/v1/payments/${actionDialog.payment.id}/verify`, { method: 'POST' });
      } else {
        const endpoint =
          actionDialog.type === 'reject'
            ? `/api/v1/payments/${actionDialog.payment.id}/reject`
            : `/api/v1/payments/${actionDialog.payment.id}/reverse`;
        await apiJson(endpoint, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
      }
      setActionDialog(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses tindakan.');
    } finally {
      setActionLoading(false);
    }
  };

  const selectedHouseCode =
    households.find((h) => h.id === selectedHouseId)?.houseCode ?? 'Rumah Terpilih';

  if (showRecord) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowRecord(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Pembayaran</span>
          </button>
          <div>
            <h1 className="text-lg font-bold text-[#173C35] tracking-tight">Catat Pembayaran Iuran</h1>
            <p className="text-xs text-[#64748B]">
              Pilih rumah tangga dan alokasikan pembayaran ke tagihan yang belum lunas.
            </p>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        <form onSubmit={handleRequestRecordPayment} className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-3xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Rumah Tangga *</label>
              <select
                value={selectedHouseId}
                onChange={(e) => {
                  setSelectedHouseId(e.target.value);
                  setAllocInputs({});
                }}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
              >
                {households.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.houseCode}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Kanal Pembayaran *</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
              >
                <option value="cash">Tunai</option>
                <option value="bank_transfer">Transfer Bank</option>
                <option value="qris_manual">QRIS / Referensi Manual</option>
                <option value="other">Lainnya</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-2">
              Alokasi Tagihan Belum Lunas ({houseUnpaidInvoices.length})
            </label>
            {houseUnpaidInvoices.length === 0 ? (
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] p-3 text-xs text-[#64748B]">
                Rumah ini tidak memiliki tagihan yang belum lunas.
              </div>
            ) : (
              <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg max-h-72 overflow-y-auto">
                {houseUnpaidInvoices.map((inv) => {
                  const remaining = Math.max(0, Number(inv.amount) - Number(inv.paidAmount));
                  const checked = allocInputs[inv.id] !== undefined;
                  return (
                    <div key={inv.id} className="p-3 flex items-center justify-between gap-3 text-sm">
                      <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => toggleInvoiceAllocation(inv, e.target.checked)}
                          className="rounded border-[#E2E8F0] text-[#173C35]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#1F2937] truncate">
                            {inv.feeNameSnapshot} · {inv.periodLabel}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            Sisa tagihan: Rp {remaining.toLocaleString('id-ID')}
                          </p>
                        </div>
                      </label>
                      {checked && (
                        <input
                          type="number"
                          min={1}
                          max={remaining}
                          value={allocInputs[inv.id] ?? ''}
                          onChange={(e) =>
                            setAllocInputs((prev) => ({ ...prev, [inv.id]: e.target.value }))
                          }
                          className="w-28 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-right text-xs font-mono-tabular focus:border-[#2E765D] focus:outline-none"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Nomor Referensi / Mutasi</label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="Contoh: TRF-BCA-1029"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Keterangan Bukti Bayar</label>
              <input
                type="text"
                value={proofLabel}
                onChange={(e) => setProofLabel(e.target.value)}
                placeholder="Contoh: Struk Transfer / Kwitansi #12"
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
              />
            </div>
          </div>

          {canVerifyOrReverse && (
            <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
              <input
                type="checkbox"
                checked={autoVerify}
                onChange={(e) => setAutoVerify(e.target.checked)}
                className="rounded border-[#E2E8F0] text-[#173C35]"
              />
              <span>Langsung verifikasi dan posting ke buku kas saat disimpan</span>
            </label>
          )}

          <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
            <div>
              <span className="text-xs text-[#64748B]">Total Dialokasikan: </span>
              <MoneyDisplay amount={totalAllocated} className="text-base font-bold text-[#173C35]" />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowRecord(false)}
                className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving || totalAllocated <= 0}
                className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46] disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan Pembayaran'}
              </button>
            </div>
          </div>
        </form>

        <ConfirmDialog
          open={pendingRecordConfirm}
          title="Konfirmasi Catat Pembayaran?"
          description={`Catat pembayaran dari ${selectedHouseCode} sebesar Rp ${totalAllocated.toLocaleString('id-ID')} melalui ${CHANNEL_LABELS[channel] ?? channel}${canVerifyOrReverse && autoVerify ? ' dan langsung verifikasi ke buku kas' : ''}?`}
          confirmLabel="Ya, Simpan Pembayaran"
          loading={saving}
          onConfirm={executeRecordPayment}
          onCancel={() => setPendingRecordConfirm(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">Pembayaran & Verifikasi</h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Setiap pembayaran dialokasikan ke tagihan spesifik dan masuk ke buku kas setelah diverifikasi bendahara.
          </p>
          </div>
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
          {canVerifyOrReverse && (
            <button
              type="button"
              onClick={() => setShowQrisModal(true)}
              className="rukunin-btn-outline min-h-[42px] px-3 sm:px-3.5 py-2 text-xs sm:text-sm whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-[#2E765D] shrink-0" />
              <span className="truncate">Atur QRIS</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowRecord(true)}
            className={`rukunin-btn-primary min-h-[42px] px-3 sm:px-4 py-2 text-xs sm:text-sm whitespace-nowrap ${
              !canVerifyOrReverse ? 'col-span-2' : ''
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="truncate">Catat Pembayaran</span>
          </button>
        </div>
        </div>

      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
          {error}
          </div>
      )}

      {/* Compact Search + Filter Popup Trigger */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari rumah, referensi, atau bukti bayar..."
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

      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs">
          <span className="text-[#475569]">
            Menampilkan <strong className="text-[#173C35] font-mono-tabular">{filteredPayments.length}</strong> pembayaran ·{' '}
            <strong className="text-[#173C35]">
              {[
                statusFilter !== 'all'
                  ? PAYMENT_STATUS_OPTIONS.find((s) => s.id === statusFilter)?.label
                  : null,
                channelFilter !== 'all'
                  ? PAYMENT_CHANNEL_OPTIONS.find((c) => c.id === channelFilter)?.label
                  : null,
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
        <TablePageSkeleton rows={6} label="Memuat catatan pembayaran..." />
      ) : filteredPayments.length === 0 ? (
        <EmptyState
          title="Belum ada catatan pembayaran"
          description={
            activeFilterCount > 0 || search.trim()
              ? 'Tidak ada pembayaran yang cocok dengan filter atau kata kunci saat ini.'
              : 'Catat pembayaran tunai atau transfer dari warga dan alokasikan ke tagihan rumah tangga.'
          }
          actionLabel={activeFilterCount > 0 ? 'Reset Filter' : 'Catat Pembayaran'}
          onAction={activeFilterCount > 0 ? resetFilters : () => setShowRecord(true)}
        />
      ) : (
        <>
          <div className="hidden md:block rukunin-table-wrap">
            <div className="overflow-x-auto">
              <table className="rukunin-table min-w-[820px]">
                <thead>
                  <tr>
                    <th className="w-[100px]">Rumah</th>
                    <th className="w-[210px]">Metode & Waktu</th>
                    <th>Alokasi & Bukti</th>
                    <th className="w-[140px] text-right">Nominal</th>
                    <th className="w-[155px]">Status</th>
                    {canVerifyOrReverse && <th className="w-[190px] text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {pagedPayments.map((pmt) => (
                    <tr key={pmt.id}>
                      <td className="font-semibold text-[#173C35] whitespace-nowrap">{pmt.houseCode}</td>
                      <td>
                        <div className="font-medium text-[#1F2937]">{CHANNEL_LABELS[pmt.channel] ?? pmt.channel}</div>
                        <div className="text-xs text-[#64748B] whitespace-nowrap">{formatDateTimeId(pmt.paidAt)}</div>
                        {pmt.referenceNumber && (
                          <div className="text-[11px] font-mono-tabular text-[#64748B]">Ref: {pmt.referenceNumber}</div>
                        )}
                      </td>
                      <td>
                        {pmt.allocations.length > 0 ? (
                          <p className="text-xs text-[#202925] leading-relaxed">
                            {pmt.allocations
                              .map((a) => `${a.feeName} ${a.periodLabel} (Rp ${Number(a.amount).toLocaleString('id-ID')})`)
                              .join(' · ')}
                          </p>
                        ) : (
                          <span className="text-xs text-[#64748B]">Tanpa alokasi tagihan</span>
                        )}
                        {pmt.proofLabel && <p className="mt-0.5 text-xs text-[#64748B]">Bukti: {pmt.proofLabel}</p>}
                        {pmt.proofDataUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewProofUrl(pmt.proofDataUrl ?? null)}
                            className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-[#F8FAF9] px-2 py-1 text-[11px] font-semibold text-[#173C35] hover:border-[#2E765D] transition-colors"
                          >
                            <ImageIcon className="w-3.5 h-3.5 text-[#2E765D]" />
                            <span>Lihat Bukti</span>
                          </button>
                        )}
                        {(pmt.rejectionReason || pmt.reversalReason) && (
                          <p className="mt-1 text-xs text-[#DC2626]">
                            Catatan: {pmt.rejectionReason || pmt.reversalReason}
                          </p>
                        )}
                      </td>
                      <td className="text-right font-bold text-[#173C35] whitespace-nowrap">
                        <MoneyDisplay amount={pmt.amount} />
                      </td>
                      <td className="whitespace-nowrap">
                        <StatusLabel status={pmt.status} />
                      </td>
                      {canVerifyOrReverse && (
                        <td className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            {pmt.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setActionDialog({ type: 'verify', payment: pmt })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2E765D] text-white text-xs font-medium hover:bg-[#245f4b] transition-colors whitespace-nowrap"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Verifikasi</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setActionDialog({ type: 'reject', payment: pmt })}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[#DC2626] text-xs font-medium hover:bg-red-50 transition-colors whitespace-nowrap"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>Tolak</span>
                                </button>
                              </>
                            )}
                            {pmt.status === 'verified' && (
                              <button
                                type="button"
                                onClick={() => setActionDialog({ type: 'reverse', payment: pmt })}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F5F7F4] transition-colors whitespace-nowrap"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Koreksi</span>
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
            {pagedPayments.map((pmt) => (
              <div
                key={pmt.id}
                className="rukunin-card-interactive rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-4 sm:p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#173C35]">{pmt.houseCode}</span>
                      <span className="text-xs text-[#64748B]">·</span>
                      <span className="text-xs text-[#475569]">{CHANNEL_LABELS[pmt.channel] ?? pmt.channel}</span>
                      {pmt.referenceNumber && (
                        <>
                          <span className="text-xs text-[#64748B]">·</span>
                          <span className="text-xs font-mono-tabular text-[#64748B]">{pmt.referenceNumber}</span>
                        </>
                      )}
                      <span className="text-xs text-[#64748B]">·</span>
                      <span className="text-xs text-[#64748B]">{formatDateTimeId(pmt.paidAt)}</span>
                    </div>
                    {pmt.proofLabel && (
                      <p className="mt-1 text-xs text-[#475569]">Bukti: {pmt.proofLabel}</p>
                    )}
                    {pmt.proofDataUrl && (
                      <div className="mt-2 flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewProofUrl(pmt.proofDataUrl ?? null)}
                          className="group inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 pr-3 hover:border-[#2E765D] transition-colors"
                        >
                          <img
                            src={pmt.proofDataUrl}
                            alt="Thumbnail bukti transfer"
                            className="h-9 w-9 rounded object-cover border border-[#E2E8F0]"
                          />
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#173C35] group-hover:underline">
                            <ImageIcon className="w-3.5 h-3.5 text-[#2E765D]" />
                            <span>Lihat Bukti Pembayaran</span>
                          </span>
                        </button>
                      </div>
                    )}
                    {pmt.allocations.length > 0 && (
                      <p className="mt-1 text-xs text-[#64748B]">
                        Alokasi:{' '}
                        {pmt.allocations
                          .map((a) => `${a.feeName} ${a.periodLabel} (Rp ${Number(a.amount).toLocaleString('id-ID')})`)
                          .join(' · ')}
                      </p>
                    )}
                    {(pmt.rejectionReason || pmt.reversalReason) && (
                      <p className="mt-1 text-xs text-[#DC2626]">
                        Catatan: {pmt.rejectionReason || pmt.reversalReason}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between gap-2.5 pt-2.5 sm:pt-0 border-t border-[#E8EFEA] sm:border-t-0 shrink-0">
                    <div className="sm:text-right">
                      <div className="text-base font-bold text-[#173C35]">
                        <MoneyDisplay amount={pmt.amount} />
                      </div>
                      <StatusLabel status={pmt.status} />
                    </div>

                    {canVerifyOrReverse && (
                      <div className="flex flex-wrap items-center gap-2">
                        {pmt.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setActionDialog({ type: 'verify', payment: pmt })}
                              className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2E765D] text-white text-xs font-semibold hover:bg-[#245f4b] transition-colors"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Verifikasi</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActionDialog({ type: 'reject', payment: pmt })}
                              className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[#DC2626] text-xs font-semibold hover:bg-red-50 transition-colors"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Tolak</span>
                            </button>
                          </>
                        )}
                        {pmt.status === 'verified' && (
                          <button
                            type="button"
                            onClick={() => setActionDialog({ type: 'reverse', payment: pmt })}
                            className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F5F7F4] transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Koreksi</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <PaginationBar
            page={payPage}
            totalPages={payTotalPages}
            totalItems={payTotalItems}
            pageSize={10}
            itemLabel="pembayaran"
            onPageChange={setPayPage}
          />
        </>
      )}

      <ConfirmDialog
        open={Boolean(actionDialog)}
        title={
          actionDialog?.type === 'verify'
            ? 'Verifikasi Pembayaran?'
            : actionDialog?.type === 'reject'
              ? 'Tolak Pembayaran?'
              : 'Koreksi Pembayaran (Reversal)?'
        }
        description={
          actionDialog?.type === 'verify'
            ? `Pembayaran sebesar Rp ${Number(actionDialog.payment.amount).toLocaleString('id-ID')} dari ${actionDialog.payment.houseCode} akan diverifikasi dan langsung diposting ke buku kas.`
            : actionDialog?.type === 'reject'
              ? `Pembayaran sebesar Rp ${Number(actionDialog.payment.amount).toLocaleString('id-ID')} dari ${actionDialog.payment.houseCode} akan ditandai ditolak dan tidak memengaruhi saldo kas.`
              : `Sistem tidak menghapus riwayat pembayaran. Reversal akan membuat jurnal pembalik di buku kas dan mengembalikan status tagihan ${actionDialog?.payment.houseCode}.`
        }
        confirmLabel={
          actionDialog?.type === 'verify'
            ? 'Ya, Verifikasi'
            : actionDialog?.type === 'reject'
              ? 'Tolak Pembayaran'
              : 'Proses Reversal'
        }
        requireReason={actionDialog?.type !== 'verify'}
        danger={actionDialog?.type !== 'verify'}
        loading={actionLoading}
        onConfirm={handleConfirmAction}
        onCancel={() => setActionDialog(null)}
      />

      {/* Filter Popup */}
      <Modal
        open={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        title="Filter Pembayaran"
        subtitle="Saring riwayat pembayaran berdasarkan status atau kanal."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-2">Status Pembayaran</label>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_STATUS_OPTIONS.map((opt) => (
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
            <label className="block text-xs font-medium text-[#1F2937] mb-1.5">Kanal Pembayaran</label>
            <select
              value={draftChannel}
              onChange={(e) => setDraftChannel(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#1F2937] focus:border-[#2E765D] focus:outline-none"
            >
              {PAYMENT_CHANNEL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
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

      <Modal
        open={Boolean(previewProofUrl)}
        onClose={() => setPreviewProofUrl(null)}
        title="Foto Bukti Transfer Warga"
      >
        {previewProofUrl && (
          <div className="flex justify-center">
            <img
              src={previewProofUrl}
              alt="Foto bukti pembayaran warga"
              className="max-h-[70vh] rounded-xl border border-[#E2E8F0] object-contain"
            />
            </div>
        )}
      </Modal>

      <Modal
        open={showQrisModal}
        onClose={() => setShowQrisModal(false)}
        title="QRIS & Rekening Pembayaran RT"
        subtitle="Unggah QRIS dari DANA / DANA Bisnis atau rekening kas RT agar warga dapat langsung scan dan unggah bukti."
        maxWidth="max-w-3xl"
      >
        <QrisSettingsCard
          tenantName="Lingkungan RT"
          canEdit={canVerifyOrReverse}
          embedded
          onSaved={() => {
            setShowQrisModal(false);
          }}
        />
      </Modal>
    </div>
  );
};
