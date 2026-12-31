import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  Check,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { ACCOUNT_TYPE_LABELS, formatDateId, formatDateTimeId } from '../lib/format.ts';
import { TablePageSkeleton } from './Skeletons.tsx';
import { ConfirmDialog, EmptyState, FloatingToast, Modal, MoneyDisplay, PaginationBar, StatusLabel, usePagination } from './UIPrimitives.tsx';

export type LedgerSubTab = 'expenses' | 'ledger' | 'accounts' | 'income' | 'record_expense';

interface CashAccount {
  id: string;
  name: string;
  accountType: string;
  openingBalance: string;
  totalIncome: string;
  totalExpense: string;
  currentBalance: string;
}

interface ExpenseItem {
  id: string;
  cashAccountId: string | null;
  cashAccountName: string | null;
  fundingSourceLabel?: string | null;
  category: string;
  description: string;
  amount: string;
  expenseDate: string;
  proofLabel: string | null;
  status: string;
  rejectionReason: string | null;
  voidReason: string | null;
}

interface LedgerEntry {
  id: string;
  cashAccountId: string;
  cashAccountName: string;
  entryType: string;
  amount: string;
  direction: 1 | -1;
  sourceType: string;
  description: string;
  postedAt: string;
}

const EXPENSE_STATUS_LABELS: Record<string, string> = {
  all: 'Semua Status',
  pending_approval: 'Menunggu Persetujuan',
  posted: 'Terposting',
  rejected: 'Ditolak',
  voided: 'Dibatalkan (Void)',
};

export const LedgerExpensesView: React.FC<{
  role: string;
  activeTab: LedgerSubTab;
  onTabChange: (tab: LedgerSubTab) => void;
}> = ({ role, activeTab, onTabChange }) => {
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filter popup states
  const [accountFilter, setAccountFilter] = useState('all');
  const [expenseStatusFilter, setExpenseStatusFilter] = useState('all');
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [draftAccountFilter, setDraftAccountFilter] = useState('all');
  const [draftExpenseStatus, setDraftExpenseStatus] = useState('all');

  // Record expense form states
  const [expAccountId, setExpAccountId] = useState('');
  const [expFundingSourceLabel, setExpFundingSourceLabel] = useState('');
  const [expCategory, setExpCategory] = useState('Kebersihan & Pengangkutan');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState('2026-12-11');
  const [expProof, setExpProof] = useState('');
  const [expPostNow, setExpPostNow] = useState(true);

  const [editExpense, setEditExpense] = useState<ExpenseItem | null>(null);
  const [editExpCategory, setEditExpCategory] = useState('');
  const [editExpDesc, setEditExpDesc] = useState('');
  const [editExpAmount, setEditExpAmount] = useState('');
  const [editExpDate, setEditExpDate] = useState('');
  const [editExpProof, setEditExpProof] = useState('');
  const [editExpFundingSource, setEditExpFundingSource] = useState('');
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<ExpenseItem | null>(null);

  // Manual income modal/form states
  const [showManualIncome, setShowManualIncome] = useState(false);
  const [incAccountId, setIncAccountId] = useState('');
  const [incAmount, setIncAmount] = useState('');
  const [incDesc, setIncDesc] = useState('');

  // Add account modal states
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState('general');
  const [accOpening, setAccOpening] = useState('0');
  const [editAccountTarget, setEditAccountTarget] = useState<CashAccount | null>(null);
  const [editAccName, setEditAccName] = useState('');
  const [editAccType, setEditAccType] = useState('general');
  const [deleteAccountTarget, setDeleteAccountTarget] = useState<CashAccount | null>(null);

  const [saving, setSaving] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    type: 'reject' | 'void';
    expense: ExpenseItem;
  } | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState<
    | { type: 'create_expense' }
    | { type: 'manual_income' }
    | { type: 'create_account' }
    | { type: 'approve_expense'; expense: ExpenseItem }
    | null
  >(null);

  const isChair = role === 'rt_chair';
  const canManage = role === 'rt_chair' || role === 'treasurer';

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [accRes, expRes, ledRes] = await Promise.all([
        apiJson<{ cashAccounts: CashAccount[] }>('/api/v1/cash-accounts'),
        apiJson<{ expenses: ExpenseItem[] }>('/api/v1/expenses'),
        apiJson<{ entries: LedgerEntry[] }>('/api/v1/ledger/entries'),
      ]);
      setAccounts(accRes.cashAccounts);
      setExpenses(expRes.expenses);
      setEntries(ledRes.entries);
      if (!expAccountId) {
        setExpAccountId(accRes.cashAccounts[0]?.id ?? '__non_kas__');
      }
      if (accRes.cashAccounts.length > 0 && !incAccountId) {
        setIncAccountId(accRes.cashAccounts[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat buku kas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (accountFilter !== 'all' && e.cashAccountId !== accountFilter) return false;
      return true;
    });
  }, [entries, accountFilter]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      if (accountFilter === 'non_kas' && exp.cashAccountId !== null) return false;
      if (accountFilter !== 'all' && accountFilter !== 'non_kas' && exp.cashAccountId !== accountFilter) return false;
      if (expenseStatusFilter !== 'all' && exp.status !== expenseStatusFilter) return false;
      return true;
    });
  }, [expenses, accountFilter, expenseStatusFilter]);

  const manualIncomeEntries = useMemo(() => {
    return entries.filter(
      (e) =>
        e.entryType === 'manual_income' &&
        (accountFilter === 'all' || e.cashAccountId === accountFilter),
    );
  }, [entries, accountFilter]);

  const {
    page: expPage,
    setPage: setExpPage,
    totalPages: expTotalPages,
    totalItems: expTotalItems,
    pageItems: pagedExpenses,
  } = usePagination(filteredExpenses, 10);

  const {
    page: entryPage,
    setPage: setEntryPage,
    totalPages: entryTotalPages,
    totalItems: entryTotalItems,
    pageItems: pagedEntries,
  } = usePagination(filteredEntries, 10);

  useEffect(() => {
    setExpPage(1);
    setEntryPage(1);
  }, [accountFilter, expenseStatusFilter, setExpPage, setEntryPage]);

  const openFilterModal = () => {
    setDraftAccountFilter(accountFilter);
    setDraftExpenseStatus(expenseStatusFilter);
    setShowFilterModal(true);
  };

  const applyFilterModal = () => {
    setAccountFilter(draftAccountFilter);
    setExpenseStatusFilter(draftExpenseStatus);
    setShowFilterModal(false);
  };

  const resetFilters = () => {
    setAccountFilter('all');
    setExpenseStatusFilter('all');
    setDraftAccountFilter('all');
    setDraftExpenseStatus('all');
    setShowFilterModal(false);
  };

  const activeFilterCount =
    (accountFilter !== 'all' ? 1 : 0) +
    (activeTab === 'expenses' && expenseStatusFilter !== 'all' ? 1 : 0);

  const executeConfirmedSubmit = async () => {
    if (!confirmSubmit) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (confirmSubmit.type === 'create_expense') {
        const isNonCash = expAccountId === '__non_kas__';
        await apiJson('/api/v1/expenses', {
          method: 'POST',
          body: JSON.stringify({
            cashAccountId: isNonCash ? null : expAccountId,
            fundingSourceLabel: isNonCash ? expFundingSourceLabel.trim() : null,
            category: expCategory,
            description: expDesc,
            amount: expAmount,
            expenseDate: expDate,
            proofLabel: expProof || null,
            postImmediately: isNonCash ? true : expPostNow,
          }),
        });
        setExpDesc('');
        setExpAmount('');
        setExpProof('');
        setExpFundingSourceLabel('');
        setNotice(
          isNonCash
            ? 'Pengeluaran di luar akun kas berhasil dicatat.'
            : 'Pengeluaran berhasil dicatat.',
        );
        if (activeTab === 'record_expense') {
          onTabChange('expenses');
        }
      } else if (confirmSubmit.type === 'manual_income') {
        await apiJson('/api/v1/ledger/manual-income', {
          method: 'POST',
          body: JSON.stringify({
            cashAccountId: incAccountId,
            amount: incAmount,
            description: incDesc,
          }),
        });
        setShowManualIncome(false);
        setIncAmount('');
        setIncDesc('');
        setNotice('Pemasukan non-iuran berhasil diposting ke buku kas.');
      } else if (confirmSubmit.type === 'create_account') {
        await apiJson('/api/v1/cash-accounts', {
          method: 'POST',
          body: JSON.stringify({
            name: accName,
            accountType: accType,
            openingBalance: accOpening || '0',
          }),
        });
        setShowAddAccount(false);
        setAccName('');
        setAccOpening('0');
        setNotice('Akun kas baru berhasil ditambahkan.');
      } else if (confirmSubmit.type === 'approve_expense') {
        await apiJson(`/api/v1/expenses/${confirmSubmit.expense.id}/approve`, { method: 'POST' });
        setNotice('Pengeluaran disetujui dan diposting ke buku kas.');
      }
      setConfirmSubmit(null);
      await loadData();
    } catch (err) {
      setConfirmSubmit(null);
      setError(err instanceof Error ? err.message : 'Gagal memproses transaksi kas.');
    } finally {
      setSaving(false);
    }
  };

  const openEditExpense = (exp: ExpenseItem) => {
    setEditExpense(exp);
    setEditExpCategory(exp.category);
    setEditExpDesc(exp.description);
    setEditExpAmount(String(Number(exp.amount)));
    setEditExpDate(exp.expenseDate.slice(0, 10));
    setEditExpProof(exp.proofLabel ?? '');
    setEditExpFundingSource(exp.fundingSourceLabel ?? '');
  };

  const handleSaveEditExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExpense) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/expenses/${editExpense.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          category: editExpCategory,
          description: editExpDesc,
          amount: Number(editExpAmount),
          expenseDate: editExpDate,
          proofLabel: editExpProof || null,
          fundingSourceLabel: !editExpense.cashAccountId ? editExpFundingSource : undefined,
        }),
      });
      setEditExpense(null);
      setNotice('Catatan pengeluaran berhasil diperbarui.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui pengeluaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async () => {
    if (!deleteExpenseTarget) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/expenses/${deleteExpenseTarget.id}`, { method: 'DELETE' });
      setDeleteExpenseTarget(null);
      setNotice('Catatan pengeluaran berhasil dihapus.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pengeluaran.');
    } finally {
      setSaving(false);
    }
  };

  const openEditAccount = (acc: CashAccount) => {
    setEditAccountTarget(acc);
    setEditAccName(acc.name);
    setEditAccType(acc.accountType);
  };

  const handleSaveEditAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editAccountTarget) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/cash-accounts/${editAccountTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editAccName, accountType: editAccType }),
      });
      setEditAccountTarget(null);
      setNotice('Akun kas berhasil diperbarui.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui akun kas.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deleteAccountTarget) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/v1/cash-accounts/${deleteAccountTarget.id}`, { method: 'DELETE' });
      setDeleteAccountTarget(null);
      setNotice('Akun kas berhasil dihapus.');
      await loadData();
    } catch (err) {
      setDeleteAccountTarget(null);
      setError(err instanceof Error ? err.message : 'Gagal menghapus akun kas.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmExpenseAction = async (reason?: string) => {
    if (!confirmAction || !reason) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const endpoint =
        confirmAction.type === 'reject'
          ? `/api/v1/expenses/${confirmAction.expense.id}/reject`
          : `/api/v1/expenses/${confirmAction.expense.id}/void`;
      await apiJson(endpoint, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setConfirmAction(null);
      setNotice(
        confirmAction.type === 'reject'
          ? 'Pengajuan pengeluaran berhasil ditolak.'
          : 'Pengeluaran berhasil dibatalkan dengan jurnal reversal.',
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pengeluaran.');
    } finally {
      setSaving(false);
    }
  };

  const sectionMeta: Record<LedgerSubTab, { title: string; subtitle: string }> = {
    expenses: {
      title: 'Pengeluaran & Persetujuan',
      subtitle: 'Pantau pengajuan pengeluaran operasional dan persetujuan Ketua RT.',
    },
    ledger: {
      title: 'Buku Besar Mutasi',
      subtitle: 'Catatan mutasi pemasukan dan pengeluaran permanen di seluruh akun kas.',
    },
    accounts: {
      title: 'Akun Kas Lingkungan',
      subtitle: 'Kelola daftar akun kas terpisah seperti Kas Kebersihan, Keamanan, dan Sosial.',
    },
    income: {
      title: 'Pemasukan Lain (Non-Iuran)',
      subtitle: 'Catat sumbangan, hibah, atau pemasukan di luar tagihan rutin warga.',
    },
    record_expense: {
      title: 'Catat Pengeluaran Kas',
      subtitle: 'Pengeluaran di atas batas kebijakan otomatis menunggu persetujuan Ketua RT.',
    },
  };

  const currentMeta = sectionMeta[activeTab];
  const selectedAccountName =
    accounts.find((a) => a.id === accountFilter)?.name ?? 'Semua Akun Kas';

  const confirmDialogEl = (
    <ConfirmDialog
      open={Boolean(confirmSubmit)}
      title={
        confirmSubmit?.type === 'create_expense'
          ? 'Konfirmasi Catat Pengeluaran?'
          : confirmSubmit?.type === 'manual_income'
            ? 'Konfirmasi Posting Pemasukan?'
            : confirmSubmit?.type === 'create_account'
              ? 'Konfirmasi Buat Akun Kas?'
              : 'Setujui & Posting Pengeluaran?'
      }
      description={
        confirmSubmit?.type === 'create_expense'
          ? expAccountId === '__non_kas__'
            ? `Pengeluaran non-kas "${expDesc}" sebesar Rp ${Number(expAmount || 0).toLocaleString('id-ID')} (${expFundingSourceLabel || 'Sumber Non-Kas'}) akan dicatat tanpa memotong saldo kas RT.`
            : `Pengeluaran "${expDesc}" sebesar Rp ${Number(expAmount || 0).toLocaleString('id-ID')} akan dicatat pada akun ${accounts.find((a) => a.id === expAccountId)?.name ?? 'kas terpilih'}.`
          : confirmSubmit?.type === 'manual_income'
            ? `Pemasukan non-iuran "${incDesc}" sebesar Rp ${Number(incAmount || 0).toLocaleString('id-ID')} akan diposting permanen ke akun ${accounts.find((a) => a.id === incAccountId)?.name ?? 'kas terpilih'}.`
            : confirmSubmit?.type === 'create_account'
              ? `Akun kas baru "${accName}" dengan saldo awal Rp ${Number(accOpening || 0).toLocaleString('id-ID')} akan ditambahkan.`
              : confirmSubmit?.type === 'approve_expense'
                ? `Pengeluaran "${confirmSubmit.expense.description}" sebesar Rp ${Number(confirmSubmit.expense.amount).toLocaleString('id-ID')} akan disetujui dan langsung memotong saldo ${confirmSubmit.expense.cashAccountName}.`
                : ''
      }
      confirmLabel="Ya, Konfirmasi"
      loading={saving}
      onConfirm={executeConfirmedSubmit}
      onCancel={() => setConfirmSubmit(null)}
    />
  );

  if (showManualIncome) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowManualIncome(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Pemasukan Lain</span>
          </button>
          <div>
            <h1 className="text-lg font-bold text-[#173C35] tracking-tight">Catat Pemasukan Non-Iuran</h1>
            <p className="text-xs text-[#64748B]">Untuk donasi warga, bantuan kelurahan, atau pemasukan di luar tagihan rutin.</p>
          </div>
        </div>
        {error && <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">{error}</div>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmSubmit({ type: 'manual_income' });
          }}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl"
        >
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Akun Kas Tujuan *</label>
            <select
              value={incAccountId}
              onChange={(e) => setIncAccountId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Nominal (Rp) *</label>
            <input
              type="number"
              required
              min={1}
              value={incAmount}
              onChange={(e) => setIncAmount(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Sumber / Keterangan *</label>
            <input
              type="text"
              required
              value={incDesc}
              onChange={(e) => setIncDesc(e.target.value)}
              placeholder="Contoh: Sumbangan sukarela acara kerja bakti"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowManualIncome(false)} className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-[#2E765D] text-white text-sm font-medium hover:bg-[#245f4b]">
              Posting Pemasukan
            </button>
          </div>
        </form>
        {confirmDialogEl}
      </div>
    );
  }

  if (showAddAccount) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAddAccount(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Akun Kas</span>
          </button>
          <h1 className="text-lg font-bold text-[#173C35] tracking-tight">Tambah Akun Kas Baru</h1>
        </div>
        {error && <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">{error}</div>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setConfirmSubmit({ type: 'create_account' });
          }}
          className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl"
        >
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Nama Akun Kas *</label>
            <input
              type="text"
              required
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="Contoh: Kas Pembangunan Posyandu"
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Jenis Kas</label>
              <select
                value={accType}
                onChange={(e) => setAccType(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
              >
                <option value="general">Kas Umum</option>
                <option value="waste">Kebersihan &amp; Sampah</option>
                <option value="security">Keamanan &amp; Ronda</option>
                <option value="social">Sosial &amp; Lingkungan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Saldo Awal (Rp)</label>
              <input
                type="number"
                min={0}
                value={accOpening}
                onChange={(e) => setAccOpening(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAddAccount(false)} className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46]">
              Simpan Akun Kas
            </button>
          </div>
        </form>
        {confirmDialogEl}
      </div>
    );
  }

  if (editAccountTarget) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setEditAccountTarget(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Akun Kas</span>
          </button>
          <h1 className="text-lg font-bold text-[#173C35] tracking-tight">Edit Akun Kas</h1>
        </div>
        {error && <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">{error}</div>}
        <form onSubmit={handleSaveEditAccount} className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl">
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Nama Akun Kas *</label>
            <input
              type="text"
              required
              value={editAccName}
              onChange={(e) => setEditAccName(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Jenis Kas</label>
            <select
              value={editAccType}
              onChange={(e) => setEditAccType(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
            >
              <option value="general">Kas Umum</option>
              <option value="waste">Kebersihan &amp; Sampah</option>
              <option value="security">Keamanan &amp; Ronda</option>
              <option value="social">Sosial &amp; Lingkungan</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditAccountTarget(null)} className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46]">
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (editExpense) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setEditExpense(null)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Pengeluaran</span>
          </button>
          <div>
            <h1 className="text-lg font-bold text-[#173C35] tracking-tight">Edit Catatan Pengeluaran</h1>
            <p className="text-xs text-[#64748B]">
              {editExpense.cashAccountId ? `Akun ${editExpense.cashAccountName}` : 'Pengeluaran Di Luar Akun Kas (Non-Kas)'}
            </p>
          </div>
        </div>
        {error && <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">{error}</div>}
        <form onSubmit={handleSaveEditExpense} className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4 max-w-2xl">
          {!editExpense.cashAccountId && (
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Sumber Dana Non-Kas *</label>
              <input
                type="text"
                required
                value={editExpFundingSource}
                onChange={(e) => setEditExpFundingSource(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
              />
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Kategori *</label>
              <input
                type="text"
                required
                value={editExpCategory}
                onChange={(e) => setEditExpCategory(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-1">Nominal (Rp) *</label>
              <input
                type="number"
                required
                min={1}
                value={editExpAmount}
                onChange={(e) => setEditExpAmount(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Tanggal Pengeluaran *</label>
            <input
              type="date"
              required
              value={editExpDate}
              onChange={(e) => setEditExpDate(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Uraian Pengeluaran *</label>
            <textarea
              required
              rows={3}
              value={editExpDesc}
              onChange={(e) => setEditExpDesc(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1">Keterangan Bukti / Nota</label>
            <input
              type="text"
              value={editExpProof}
              onChange={(e) => setEditExpProof(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditExpense(null)} className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]">
              Batal
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46]">
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header per Submenu */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">{currentMeta.title}</h1>
          <p className="text-xs text-[#64748B] mt-0.5">{currentMeta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(activeTab === 'expenses' || activeTab === 'ledger' || activeTab === 'income') && (
            <button
              type="button"
              onClick={openFilterModal}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                activeFilterCount > 0
                  ? 'border-[#173C35] bg-[#173C35]/5 text-[#173C35]'
                  : 'border-[#E2E8F0] bg-white text-[#1F2937] hover:bg-[#F5F7F4]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>
          )}

          {canManage && activeTab === 'accounts' && (
            <button
              type="button"
              onClick={() => setShowAddAccount(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-medium hover:bg-[#1f4f46] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Akun Kas</span>
            </button>
          )}

          {canManage && activeTab === 'income' && (
            <button
              type="button"
              onClick={() => setShowManualIncome(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2E765D] text-white text-xs font-medium hover:bg-[#245f4b] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Catat Pemasukan Lain</span>
            </button>
          )}

          {canManage && activeTab === 'expenses' && (
            <button
              type="button"
              onClick={() => onTabChange('record_expense')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-medium hover:bg-[#1f4f46] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Catat Pengeluaran</span>
            </button>
          )}
        </div>
      </div>

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />
      {error && (
        <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Active filter summary line */}
      {activeFilterCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs">
          <span className="text-[#475569]">
            Filter aktif:{' '}
            <strong className="text-[#173C35]">
              {[
                accountFilter !== 'all' ? selectedAccountName : null,
                activeTab === 'expenses' && expenseStatusFilter !== 'all'
                  ? EXPENSE_STATUS_LABELS[expenseStatusFilter]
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
        <TablePageSkeleton rows={5} withSummaryCards label="Memuat data kas dan pengeluaran..." />
      ) : activeTab === 'accounts' ? (
        accounts.length === 0 ? (
          <EmptyState
            title="Belum ada akun kas"
            description="Tambahkan akun kas agar saldo kebersihan, keamanan, dan sosial tercatat terpisah."
            actionLabel={canManage ? 'Tambah Akun Kas' : undefined}
            onAction={canManage ? () => setShowAddAccount(true) : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {accounts.map((acc) => (
              <div
                key={acc.id}
                className="rukunin-card-interactive rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-5"
              >
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span>{ACCOUNT_TYPE_LABELS[acc.accountType] ?? acc.accountType}</span>
                  <Wallet className="w-4 h-4 text-[#2E765D]" />
                </div>
                <p className="mt-1.5 text-base font-semibold text-[#1F2937]">{acc.name}</p>
                <div className="mt-3 text-2xl font-bold text-[#173C35]">
                  <MoneyDisplay amount={acc.currentBalance} />
                </div>
                <div className="mt-4 pt-3 border-t border-[#F1F5F9] space-y-1 text-xs text-[#64748B]">
                  <div className="flex justify-between">
                    <span>Saldo awal</span>
                    <MoneyDisplay amount={acc.openingBalance} />
                  </div>
                  <div className="flex justify-between">
                    <span>Total masuk</span>
                    <MoneyDisplay amount={acc.totalIncome} className="text-[#2E765D]" />
                  </div>
                  <div className="flex justify-between">
                    <span>Total keluar</span>
                    <MoneyDisplay amount={acc.totalExpense} className="text-[#DC2626]" />
                  </div>
                </div>
                {canManage && (
                  <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEditAccount(acc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteAccountTarget(acc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DC2626]/30 px-2.5 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'income' ? (
        manualIncomeEntries.length === 0 ? (
          <EmptyState
            title="Belum ada pemasukan non-iuran"
            description="Catat donasi warga, bantuan kelurahan, atau pemasukan lain di luar tagihan rutin."
            actionLabel={canManage ? 'Catat Pemasukan Lain' : undefined}
            onAction={canManage ? () => setShowManualIncome(true) : undefined}
          />
        ) : (
          <div className="space-y-3">
            {manualIncomeEntries.map((entry) => (
              <div
                key={entry.id}
                className="rukunin-card-interactive rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#64748B]">
                    <ArrowDownLeft className="w-3.5 h-3.5 text-[#2E765D]" />
                    <span className="font-semibold text-[#173C35]">{entry.cashAccountName}</span>
                    <span>·</span>
                    <span>{formatDateTimeId(entry.postedAt)}</span>
                  </div>
                  <p className="mt-1 text-sm font-medium text-[#1F2937]">{entry.description}</p>
                </div>
                <div className="text-right shrink-0">
                  <MoneyDisplay
                    amount={entry.amount}
                    direction={1}
                    className="text-base font-bold text-[#2E765D]"
                  />
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'record_expense' ? (
        !canManage ? (
          <EmptyState
            title="Akses Terbatas"
            description="Hanya Ketua RT dan Bendahara yang dapat mencatat pengeluaran kas."
            actionLabel="Kembali ke Pengeluaran"
            onAction={() => onTabChange('expenses')}
          />
        ) : (
          <div className="w-full rukunin-card-info rukunin-motif-grid rounded-2xl border bg-white p-6">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setConfirmSubmit({ type: 'create_expense' });
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1F2937] mb-1">Akun Kas / Sumber Dana *</label>
                  <select
                    value={expAccountId}
                    onChange={(e) => setExpAccountId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm bg-white focus:border-[#2E765D] focus:outline-none"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (Saldo Rp {Number(a.currentBalance).toLocaleString('id-ID')})
                      </option>
                    ))}
                    <option value="__non_kas__">Di Luar Akun Kas (Non-Kas)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1F2937] mb-1">Kategori *</label>
                  <input
                    type="text"
                    required
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                  />
                </div>
              </div>

              {expAccountId === '__non_kas__' && (
                <div>
                  <label className="block text-xs font-medium text-[#1F2937] mb-1">Sumber Dana Non-Kas *</label>
                  <input
                    type="text"
                    required
                    value={expFundingSourceLabel}
                    onChange={(e) => setExpFundingSourceLabel(e.target.value)}
                    placeholder="Contoh: Swadaya Warga / Donatur Langsung / Dana Tunai Pengurus"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#1F2937] mb-1">Nominal (Rp) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="150000"
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1F2937] mb-1">Tanggal Pengeluaran *</label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Uraian Pengeluaran *</label>
                <textarea
                  required
                  rows={3}
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="Contoh: Pembelian perlengkapan kebersihan pos ronda"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1F2937] mb-1">Keterangan Bukti / Nota</label>
                <input
                  type="text"
                  value={expProof}
                  onChange={(e) => setExpProof(e.target.value)}
                  placeholder="Contoh: Nota Toko Bangunan Jaya #44"
                  className="w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                />
              </div>

              {expAccountId === '__non_kas__' ? (
                <p className="text-xs text-[#64748B]">
                  Pengeluaran di luar akun kas akan dicatat sebagai dokumentasi penggunaan dana swadaya tanpa memotong saldo buku kas RT.
                </p>
              ) : (
                <label className="flex items-center gap-2 text-xs text-[#475569] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={expPostNow}
                    onChange={(e) => setExpPostNow(e.target.checked)}
                    className="rounded border-[#E2E8F0] text-[#173C35]"
                  />
                  <span>Langsung posting ke buku kas bila di bawah batas persetujuan Ketua RT</span>
                </label>
              )}

              <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => onTabChange('expenses')}
                  className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569] hover:bg-[#F5F7F4]"
                >
                  Lihat Daftar Pengeluaran
                </button>
                <button
                  type="submit"
                  disabled={saving || (expAccountId !== '__non_kas__' && accounts.length === 0)}
                  className="px-5 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium hover:bg-[#1f4f46] disabled:opacity-50"
                >
                  Simpan Pengeluaran
                </button>
              </div>
            </form>
          </div>
        )
      ) : activeTab === 'expenses' ? (
        filteredExpenses.length === 0 ? (
          <EmptyState
            title="Belum ada catatan pengeluaran"
            description="Catat pengeluaran operasional RT dengan kategori, tanggal, dan keterangan bukti yang jelas."
            actionLabel={canManage ? 'Catat Pengeluaran Pertama' : undefined}
            onAction={canManage ? () => onTabChange('record_expense') : undefined}
          />
        ) : (
          (() => {
          const renderExpenseActions = (exp: ExpenseItem) => (
            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
              {isChair && exp.status === 'pending_approval' && (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmSubmit({ type: 'approve_expense', expense: exp })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2E765D] text-white text-xs font-medium hover:bg-[#245f4b] transition-colors whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Setujui & Posting</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAction({ type: 'reject', expense: exp })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[#DC2626] text-xs font-medium hover:bg-red-50 transition-colors whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Tolak</span>
                  </button>
                </>
              )}
              {canManage && !(exp.status === 'posted' && exp.cashAccountId) && (
                <>
                  <button
                    type="button"
                    onClick={() => openEditExpense(exp)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[#173C35] text-xs font-medium hover:bg-[#F5F7F4] transition-colors whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteExpenseTarget(exp)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DC2626]/30 text-[#DC2626] text-xs font-medium hover:bg-red-50 transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </>
              )}
              {canManage && exp.status === 'posted' && exp.cashAccountId && (
                <button
                  type="button"
                  onClick={() => setConfirmAction({ type: 'void', expense: exp })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[#475569] text-xs font-medium hover:bg-[#F5F7F4] transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Void</span>
                </button>
              )}
            </div>
          );

          return (
            <>
              <div className="hidden md:block rukunin-table-wrap">
                <div className="overflow-x-auto">
                  <table className="rukunin-table min-w-[820px]">
                    <thead>
                      <tr>
                        <th className="w-[125px]">Tanggal</th>
                        <th className="w-[210px]">Sumber Dana & Kategori</th>
                        <th>Uraian & Bukti</th>
                        <th className="w-[140px] text-right">Nominal</th>
                        <th className="w-[165px]">Status</th>
                        {(isChair || canManage) && <th className="w-[210px] text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {pagedExpenses.map((exp) => (
                        <tr key={exp.id}>
                          <td className="text-xs text-[#52605A] whitespace-nowrap tabular-nums">
                            {formatDateId(exp.expenseDate)}
                          </td>
                          <td>
                            {exp.cashAccountId ? (
                              <div className="font-semibold text-[#173C35]">{exp.cashAccountName}</div>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded bg-[#F5F7F4] border border-[#E2E8F0] px-2 py-0.5 text-xs font-semibold text-[#173C35]">
                                Non-Kas · {exp.fundingSourceLabel || 'Sumber Non-Kas'}
                              </span>
                            )}
                            <div className="mt-0.5 text-xs text-[#64748B]">{exp.category}</div>
                          </td>
                          <td>
                            <div className="font-medium text-[#1F2937]">{exp.description}</div>
                            {exp.proofLabel && (
                              <div className="mt-0.5 text-xs text-[#64748B]">Bukti: {exp.proofLabel}</div>
                            )}
                            {(exp.rejectionReason || exp.voidReason) && (
                              <div className="mt-0.5 text-xs text-[#DC2626]">
                                Alasan: {exp.rejectionReason || exp.voidReason}
                              </div>
                            )}
                          </td>
                          <td className="text-right font-bold text-[#DC2626] whitespace-nowrap">
                            <MoneyDisplay amount={exp.amount} />
                          </td>
                          <td className="whitespace-nowrap">
                            <StatusLabel status={exp.status} />
                          </td>
                          {(isChair || canManage) && (
                            <td className="text-right">{renderExpenseActions(exp)}</td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="md:hidden space-y-3">
                {pagedExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-4 hover:border-[#CBD5E1] transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                          {exp.cashAccountId ? (
                            <span className="font-semibold text-[#173C35]">{exp.cashAccountName}</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-[#F5F7F4] border border-[#E2E8F0] px-2 py-0.5 font-semibold text-[#173C35]">
                              Non-Kas · {exp.fundingSourceLabel || 'Sumber Non-Kas'}
                            </span>
                          )}
                          <span>·</span>
                          <span>{exp.category}</span>
                          <span>·</span>
                          <span>{formatDateId(exp.expenseDate)}</span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-[#1F2937]">{exp.description}</p>
                        {exp.proofLabel && (
                          <p className="mt-0.5 text-xs text-[#64748B]">Bukti: {exp.proofLabel}</p>
                        )}
                        {(exp.rejectionReason || exp.voidReason) && (
                          <p className="mt-1 text-xs text-[#DC2626]">
                            Alasan: {exp.rejectionReason || exp.voidReason}
                          </p>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                        <div className="text-right">
                          <div className="text-base font-bold text-[#DC2626]">
                            <MoneyDisplay amount={exp.amount} />
                          </div>
                          <StatusLabel status={exp.status} />
                        </div>
                        {renderExpenseActions(exp)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <PaginationBar
                page={expPage}
                totalPages={expTotalPages}
                totalItems={expTotalItems}
                pageSize={10}
                itemLabel="pengeluaran"
                onPageChange={setExpPage}
              />
            </>
          );
          })()
        )
      ) : filteredEntries.length === 0 ? (
        <EmptyState
          title="Buku kas masih kosong"
          description="Mutasi pemasukan dan pengeluaran terverifikasi akan tercatat di sini secara permanen."
        />
      ) : (
        <div className="rukunin-table-wrap">
          <div className="overflow-x-auto">
            <table className="rukunin-table min-w-[680px]">
              <thead>
                <tr>
                  <th className="w-[175px]">Waktu Posting</th>
                  <th className="w-[180px]">Akun Kas</th>
                  <th>Keterangan</th>
                  <th className="w-[155px] text-right">Mutasi</th>
                </tr>
              </thead>
              <tbody>
                {pagedEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="text-xs text-[#52605A] whitespace-nowrap tabular-nums">
                      {formatDateTimeId(entry.postedAt)}
                    </td>
                    <td className="text-xs font-semibold text-[#173C35] whitespace-nowrap">
                      {entry.cashAccountName}
                    </td>
                    <td className="text-[#1F2937]">{entry.description}</td>
                    <td className="text-right whitespace-nowrap">
                      <MoneyDisplay
                        amount={entry.amount}
                        direction={entry.direction}
                        className={`font-semibold ${entry.direction === 1 ? 'text-[#2E765D]' : 'text-[#DC2626]'}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={entryPage}
            totalPages={entryTotalPages}
            totalItems={entryTotalItems}
            pageSize={10}
            itemLabel="mutasi kas"
            onPageChange={setEntryPage}
          />
        </div>
      )}

      {/* Filter Popup */}
      <Modal
        open={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        title="Filter Transaksi Kas"
        subtitle="Pilih akun kas atau status untuk menyaring data."
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#1F2937] mb-1.5">Akun Kas</label>
            <select
              value={draftAccountFilter}
              onChange={(e) => setDraftAccountFilter(e.target.value)}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
            >
              <option value="all">Semua Akun Kas</option>
              <option value="non_kas">Di Luar Akun Kas (Non-Kas)</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          {activeTab === 'expenses' && (
            <div>
              <label className="block text-xs font-medium text-[#1F2937] mb-2">Status Pengeluaran</label>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(EXPENSE_STATUS_LABELS).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDraftExpenseStatus(val)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium text-left transition-colors ${
                      draftExpenseStatus === val
                        ? 'border-[#173C35] bg-[#173C35] text-white'
                        : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F5F7F4]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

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
              onClick={applyFilterModal}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-medium hover:bg-[#1f4f46]"
            >
              Terapkan Filter
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.type === 'reject' ? 'Tolak Pengajuan Pengeluaran?' : 'Batalkan Pengeluaran (Void)?'}
        description={
          confirmAction?.type === 'reject'
            ? `Pengeluaran "${confirmAction.expense.description}" tidak akan diposting ke buku kas.`
            : `Pengeluaran yang sudah diposting tidak dihapus. Sistem akan membuat jurnal reversal pembalik ke ${confirmAction?.expense.cashAccountName}.`
        }
        confirmLabel={confirmAction?.type === 'reject' ? 'Tolak Pengeluaran' : 'Void & Buat Reversal'}
        requireReason
        danger
        loading={saving}
        onConfirm={handleConfirmExpenseAction}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteAccountTarget)}
        title="Hapus Akun Kas?"
        description={
          deleteAccountTarget
            ? `Akun kas "${deleteAccountTarget.name}" akan dihapus permanen. Penghapusan hanya diizinkan bila akun belum terkait dengan iuran, pengeluaran, atau mutasi buku kas.`
            : ''
        }
        confirmLabel="Ya, Hapus Akun Kas"
        danger
        loading={saving}
        onConfirm={handleDeleteAccount}
        onCancel={() => setDeleteAccountTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteExpenseTarget)}
        title="Hapus Catatan Pengeluaran?"
        description={
          deleteExpenseTarget
            ? `Catatan pengeluaran "${deleteExpenseTarget.description}" sebesar Rp ${Number(deleteExpenseTarget.amount).toLocaleString('id-ID')} akan dihapus permanen.`
            : ''
        }
        confirmLabel="Ya, Hapus Pengeluaran"
        danger
        loading={saving}
        onConfirm={handleDeleteExpense}
        onCancel={() => setDeleteExpenseTarget(null)}
      />

      {confirmDialogEl}
    </div>
  );
};
