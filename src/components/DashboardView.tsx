import React, { useEffect, useRef, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Plus,
  Radio,
  Receipt,
  ShieldCheck,
  Siren,
  Wallet,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { ACCOUNT_TYPE_LABELS, formatDateTimeId, formatRupiah } from '../lib/format.ts';
import type { SiagaSubTab } from './siaga/types.ts';
import { useSiagaRealtime } from '../hooks/useSiagaRealtime.ts';
import { DashboardSkeleton } from './Skeletons.tsx';
import { ConfirmDialog, EmptyState, MoneyDisplay, StatusLabel } from './UIPrimitives.tsx';

export type AdminSection =
  | 'dashboard'
  | 'households'
  | 'invoices'
  | 'payments'
  | 'ledger'
  | 'reports'
  | 'announcements'
  | 'berita'
  | 'siaga'
  | 'settings';

interface DashboardSummary {
  totalBalance: string;
  totalIncome: string;
  totalExpense: string;
  cashAccounts: Array<{
    id: string;
    name: string;
    accountType: string;
    openingBalance: string;
    totalIncome: string;
    totalExpense: string;
    currentBalance: string;
  }>;
  invoiceStats: {
    totalBilled: string;
    totalCollected: string;
    totalOutstanding: string;
    paidCount: number;
    partialCount: number;
    unpaidCount: number;
    overdueCount: number;
    totalCount: number;
  };
  monthlyCashflow: Array<{ month: string; pemasukan: number; pengeluaran: number }>;
}

interface LedgerEntry {
  id: string;
  cashAccountName: string;
  entryType: string;
  amount: string;
  direction: 1 | -1;
  description: string;
  postedAt: string;
}

interface SiagaQuickSummary {
  activeSosCount: number;
  latestSosTitle: string | null;
  latestSosSender: string | null;
  groupCount: number;
  onlineCount: number;
  safeCount: number;
  needHelpCount: number;
  activeBridgeCount: number;
  defaultGroupId: string | null;
  defaultChannelId: string | null;
}

export const DashboardView: React.FC<{
  role: string;
  onNavigate: (section: AdminSection, siagaSubTab?: SiagaSubTab) => void;
  siagaRealtime?: ReturnType<typeof useSiagaRealtime>;
}> = ({ role, onNavigate, siagaRealtime }) => {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [pendingPaymentsCount, setPendingPaymentsCount] = useState(0);
  const [pendingExpensesCount, setPendingExpensesCount] = useState(0);
  const [siagaSummary, setSiagaSummary] = useState<SiagaQuickSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmSosOpen, setConfirmSosOpen] = useState(false);
  const [sendingSos, setSendingSos] = useState(false);
  const [siagaNotice, setSiagaNotice] = useState<string | null>(null);
  const [holdingTalkie, setHoldingTalkie] = useState(false);
  const pttHoldStreamRef = useRef<MediaStream | null>(null);
  const pttHoldCtxRef = useRef<AudioContext | null>(null);
  const pttHoldSeqRef = useRef<number>(0);
  const pttHoldActiveRef = useRef<boolean>(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [rep, led, pmts, exps, siagaRes] = await Promise.all([
          apiJson<DashboardSummary>('/api/v1/reports/summary'),
          apiJson<{ entries: LedgerEntry[] }>('/api/v1/ledger/entries'),
          apiJson<{ payments: Array<{ status: string }> }>('/api/v1/payments'),
          apiJson<{ expenses: Array<{ status: string }> }>('/api/v1/expenses'),
          apiJson<{
            groups?: Array<{ id: string; channels?: Array<{ id: string }> }>;
            activeSos?: Array<{ title?: string | null; senderName?: string }>;
            memberStatuses?: Array<{ safetyStatus?: string; isStale?: boolean }>;
            onlineUsers?: unknown[];
            activeBridgeCount?: number;
          }>('/api/v1/siaga/bootstrap').catch(() => null),
        ]);
        if (!active) return;
        setSummary(rep);
        setEntries(led.entries.slice(0, 6));
        setPendingPaymentsCount(pmts.payments.filter((p) => p.status === 'pending').length);
        setPendingExpensesCount(exps.expenses.filter((e) => e.status === 'pending_approval').length);
        if (siagaRes) {
          const activeSos = siagaRes.activeSos ?? [];
          const statuses = siagaRes.memberStatuses ?? [];
          const groups = siagaRes.groups ?? [];
          setSiagaSummary({
            activeSosCount: activeSos.length,
            latestSosTitle: activeSos[0]?.title ?? null,
            latestSosSender: activeSos[0]?.senderName ?? null,
            groupCount: groups.length,
            onlineCount: siagaRes.onlineUsers?.length ?? 0,
            safeCount: statuses.filter((s) => s.safetyStatus === 'safe' && !s.isStale).length,
            needHelpCount: statuses.filter(
              (s) => s.safetyStatus === 'need_help' || s.safetyStatus === 'injured',
            ).length,
            activeBridgeCount: siagaRes.activeBridgeCount ?? 0,
            defaultGroupId: groups[0]?.id ?? null,
            defaultChannelId: groups[0]?.channels?.[0]?.id ?? null,
          });
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (error || !summary) {
    return (
      <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 p-5 text-sm text-[#DC2626]">
        {error || 'Data dashboard tidak tersedia.'}
      </div>
    );
  }

  const canManageFinance = role === 'rt_chair' || role === 'treasurer';
  const totalBilledNum = Number(summary.invoiceStats.totalBilled) || 0;
  const totalCollectedNum = Number(summary.invoiceStats.totalCollected) || 0;
  const collectionPct =
    totalBilledNum > 0 ? Math.min(100, Math.round((totalCollectedNum / totalBilledNum) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Actionable pending queue alert */}
      {(pendingPaymentsCount > 0 || pendingExpensesCount > 0) && (
        <div className="rounded-xl border border-[#D97706]/30 bg-amber-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-[#1F2937]">
            <span className="font-semibold text-[#D97706]">Perlu Tindak Lanjut: </span>
            {pendingPaymentsCount > 0 && (
              <span>{pendingPaymentsCount} pembayaran menunggu verifikasi</span>
            )}
            {pendingPaymentsCount > 0 && pendingExpensesCount > 0 && <span> · </span>}
            {pendingExpensesCount > 0 && (
              <span>{pendingExpensesCount} pengajuan pengeluaran menunggu persetujuan Ketua RT</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {pendingPaymentsCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
              >
                Periksa Pembayaran
              </button>
            )}
            {pendingExpensesCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('ledger')}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
              >
                Tinjau Pengeluaran
              </button>
            )}
          </div>
        </div>
      )}

      {/* Rukunin Siaga Integrated Control Panel */}
      {(() => {
        const hasActiveSos = Boolean(siagaSummary && siagaSummary.activeSosCount > 0);
        const onlineCount = siagaRealtime?.onlineUsers.length || siagaSummary?.onlineCount || 0;
        const startHoldTalkie = async () => {
          if (!siagaRealtime || !siagaSummary?.defaultGroupId || !siagaSummary.defaultChannelId) {
            onNavigate('siaga', 'ptt');
            return;
          }
          pttHoldActiveRef.current = true;
          setHoldingTalkie(true);
          setSiagaNotice(null);
          siagaRealtime.sendWsEvent('ptt.request', {
            group_id: siagaSummary.defaultGroupId,
            channel_id: siagaSummary.defaultChannelId,
            priority: 'normal',
            client_session_id: crypto.randomUUID(),
          });
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            if (!pttHoldActiveRef.current) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            pttHoldStreamRef.current = stream;
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            pttHoldCtxRef.current = ctx;
            const src = ctx.createMediaStreamSource(stream);
            const proc = ctx.createScriptProcessor(4096, 1, 1);
            const silent = ctx.createGain();
            silent.gain.value = 0;
            let pending: number[] = [];
            pttHoldSeqRef.current = 0;
            proc.onaudioprocess = (ev) => {
              if (!pttHoldActiveRef.current) return;
              const inp = ev.inputBuffer.getChannelData(0);
              const ratio = ctx.sampleRate / 16000;
              const outLen = Math.floor(inp.length / ratio);
              for (let i = 0; i < outLen; i += 1) {
                const pos = i * ratio;
                const idx = Math.floor(pos);
                const frac = pos - idx;
                pending.push((inp[idx] ?? 0) + ((inp[idx + 1] ?? inp[idx] ?? 0) - (inp[idx] ?? 0)) * frac);
              }
              while (pending.length >= 3200) {
                const batch = pending.splice(0, 3200);
                const int16 = new Int16Array(batch.length);
                for (let j = 0; j < batch.length; j += 1) {
                  const cl = Math.max(-1, Math.min(1, batch[j]));
                  int16[j] = cl < 0 ? cl * 0x8000 : cl * 0x7fff;
                }
                const bytes = new Uint8Array(int16.buffer);
                let bin = '';
                for (let j = 0; j < bytes.length; j += 1) bin += String.fromCharCode(bytes[j]);
                pttHoldSeqRef.current += 1;
                siagaRealtime.sendWsEvent('ptt.audio_chunk', {
                  channel_id: siagaSummary.defaultChannelId,
                  mime_type: 'audio/pcm;rate=16000',
                  chunk: window.btoa(bin),
                  seq: pttHoldSeqRef.current,
                });
              }
            };
            src.connect(proc);
            proc.connect(silent);
            silent.connect(ctx.destination);
          } catch {
            setSiagaNotice('Izin mikrofon tidak tersedia di browser.');
          }
        };

        const stopHoldTalkie = () => {
          if (!pttHoldActiveRef.current) return;
          pttHoldActiveRef.current = false;
          setHoldingTalkie(false);
          if (pttHoldStreamRef.current) {
            pttHoldStreamRef.current.getTracks().forEach((t) => t.stop());
            pttHoldStreamRef.current = null;
          }
          if (pttHoldCtxRef.current) {
            void pttHoldCtxRef.current.close().catch(() => {});
            pttHoldCtxRef.current = null;
          }
          if (siagaRealtime && siagaSummary?.defaultChannelId) {
            siagaRealtime.sendWsEvent('ptt.stopped', { channel_id: siagaSummary.defaultChannelId });
          }
        };

        const triggerQuickSos = async () => {
          if (!siagaSummary?.defaultGroupId) {
            setConfirmSosOpen(false);
            onNavigate('siaga', 'sos');
            return;
          }
          setSendingSos(true);
          try {
            await apiJson('/api/v1/siaga/sos', {
              method: 'POST',
              body: JSON.stringify({
                groupId: siagaSummary.defaultGroupId,
                clientSosId: `dash-sos-${Date.now()}`,
                emergencyType: 'crime_security',
                title: 'Peringatan Darurat Lingkungan',
                description: 'Dipicu langsung dari Panel Siaga Dashboard.',
                locationFreshness: 'unavailable',
                originMode: 'online',
                triggeredAt: new Date().toISOString(),
              }),
            });
            setConfirmSosOpen(false);
            setSiagaNotice('Sinyal SOS darurat berhasil disiarkan.');
            setSiagaSummary((prev) =>
              prev ? { ...prev, activeSosCount: prev.activeSosCount + 1 } : prev,
            );
          } catch (err) {
            setSiagaNotice(err instanceof Error ? err.message : 'Gagal mengirim SOS.');
            setConfirmSosOpen(false);
          } finally {
            setSendingSos(false);
          }
        };

        return (
          <>
            <section
              aria-label="Rukunin Siaga"
              className="rounded-2xl border border-[#173C35] bg-[#173C35] text-white p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#A7F3D0]">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Rukunin Siaga</span>
                    {hasActiveSos && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2 py-0.5 text-[11px] font-bold text-white">
                        <Siren className="w-3 h-3" />
                        {siagaSummary?.activeSosCount} Darurat Aktif
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white">
                    {hasActiveSos
                      ? `${siagaSummary?.latestSosTitle || 'Sinyal SOS'} (${siagaSummary?.latestSosSender || 'Warga'})`
                      : 'Komunikasi & Keamanan Warga'}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('siaga', 'overview')}
                  className="self-start sm:self-center inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors shrink-0"
                >
                  <span>Buka Modul Siaga</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Status Metrics Strip */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4 border-y border-white/15 py-3">
                <div>
                  <p className="text-[11px] text-white/70">Grup Aktif</p>
                  <p className="text-base sm:text-lg font-bold tabular-nums text-white">
                    {siagaSummary?.groupCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-white/70">Anggota Online</p>
                  <p className="text-base sm:text-lg font-bold tabular-nums text-[#A7F3D0]">
                    {onlineCount}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-white/70">Laporan Darurat</p>
                  <p className={`text-base sm:text-lg font-bold tabular-nums ${hasActiveSos ? 'text-[#FCA5A5]' : 'text-white'}`}>
                    {siagaSummary?.activeSosCount ?? 0}
                  </p>
                </div>
              </div>

              {siagaNotice && (
                <div className="rounded-lg bg-white/10 px-3 py-2 text-xs text-white flex items-center justify-between gap-2">
                  <span>{siagaNotice}</span>
                  <button type="button" onClick={() => setSiagaNotice(null)} className="underline text-white/80">
                    Tutup
                  </button>
                </div>
              )}

              {/* Integrated Two Action Cards: Talkie (Green Hold) & SOS (Red + Confirm) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onPointerDown={() => void startHoldTalkie()}
                  onPointerUp={stopHoldTalkie}
                  onPointerCancel={stopHoldTalkie}
                  onPointerLeave={stopHoldTalkie}
                  className={`select-none text-left rounded-xl border p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    holdingTalkie
                      ? 'bg-[#1f4f46] border-[#A7F3D0]'
                      : 'bg-[#2E765D] hover:bg-[#358569] border-white/15'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                      <Radio className={`w-6 h-6 text-white ${holdingTalkie ? 'animate-pulse' : ''}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white">
                        {holdingTalkie ? 'Sedang Menyiarkan...' : 'Talkie (Push-to-Talk)'}
                      </p>
                      <p className="text-xs text-white/80 truncate">
                        {holdingTalkie ? 'Lepas tombol untuk berhenti' : 'Tekan & tahan untuk bicara ke warga'}
                      </p>
                    </div>
                  </div>
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigate('siaga', 'ptt');
                    }}
                    className="rounded-md bg-white/15 hover:bg-white/25 px-2.5 py-1 text-[11px] font-semibold text-white shrink-0"
                  >
                    Panel
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmSosOpen(true)}
                  className="text-left rounded-xl border border-white/15 bg-[#DC2626] hover:bg-[#B91C1C] p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                      <Siren className="w-6 h-6 text-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white">SOS Darurat</p>
                      <p className="text-xs text-white/85 truncate">
                        Ketuk untuk konfirmasi sinyal darurat
                      </p>
                    </div>
                  </div>
                  {hasActiveSos && (
                    <span className="rounded-full bg-white text-[#DC2626] px-2.5 py-0.5 text-xs font-extrabold shrink-0 tabular-nums">
                      {siagaSummary?.activeSosCount}
                    </span>
                  )}
                </button>
              </div>
            </section>

            <ConfirmDialog
              open={confirmSosOpen}
              title="Konfirmasi Kirim SOS Darurat?"
              description="Sinyal peringatan darurat akan disiarkan langsung ke seluruh anggota grup Rukunin Siaga yang aktif."
              confirmLabel="Siarkan SOS Sekarang"
              danger
              loading={sendingSos}
              onConfirm={triggerQuickSos}
              onCancel={() => setConfirmSosOpen(false)}
            />
          </>
        );
      })()}

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E2E8F0] bg-gradient-to-br from-[#173C35] to-[#1e4d44] text-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-white/75">
            <span>Saldo Kas Gabungan</span>
            <Wallet className="w-4 h-4 text-[#4CAF50]" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            <MoneyDisplay amount={summary.totalBalance} />
          </div>
          <p className="mt-1.5 text-xs text-white/70">
            {summary.cashAccounts.length} akun kas aktif
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 hover:border-[#CBD5E1] transition-colors">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Total Pemasukan</span>
            <ArrowDownRight className="w-4 h-4 text-[#2E765D]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#2E765D]">
            <MoneyDisplay amount={summary.totalIncome} />
          </div>
          <p className="mt-1.5 text-xs text-[#64748B]">Terposting di buku kas</p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 hover:border-[#CBD5E1] transition-colors">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Total Pengeluaran</span>
            <ArrowUpRight className="w-4 h-4 text-[#DC2626]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#DC2626]">
            <MoneyDisplay amount={summary.totalExpense} />
          </div>
          <p className="mt-1.5 text-xs text-[#64748B]">Termasuk persetujuan terposting</p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 hover:border-[#CBD5E1] transition-colors">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Tunggakan Tagihan</span>
            <Receipt className="w-4 h-4 text-[#D97706]" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#1F2937]">
            <MoneyDisplay amount={summary.invoiceStats.totalOutstanding} />
          </div>
          <div className="mt-2 space-y-1">
            <div className="h-1.5 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
              <div
                className="h-full bg-[#2E765D] rounded-full transition-all"
                style={{ width: `${collectionPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#64748B] font-mono-tabular">
              {collectionPct}% tertagih · {summary.invoiceStats.paidCount} lunas · {summary.invoiceStats.overdueCount} telat
            </p>
          </div>
        </div>
      </div>

      {/* Per Cash Account Balances */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[#1F2937]">Saldo per Akun Kas</h2>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="text-xs font-medium text-[#2E765D] hover:underline"
          >
            Lihat Buku Kas
          </button>
        </div>
        {summary.cashAccounts.length === 0 ? (
          <EmptyState
            title="Belum ada akun kas"
            description="Tambahkan akun kas seperti Kas Sampah atau Kas Keamanan untuk memisahkan pembukuan."
            actionLabel="Buka Kas & Transaksi"
            onAction={() => onNavigate('ledger')}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {summary.cashAccounts.map((acc) => (
              <div
                key={acc.id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4 hover:border-[#CBD5E1] transition-colors"
              >
                <p className="text-xs text-[#64748B]">
                  {ACCOUNT_TYPE_LABELS[acc.accountType] ?? acc.accountType}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-[#1F2937]">{acc.name}</p>
                <div className="mt-3 text-xl font-bold text-[#173C35]">
                  <MoneyDisplay amount={acc.currentBalance} />
                </div>
                <div className="mt-2 pt-2 border-t border-[#F1F5F9] flex items-center justify-between text-xs text-[#64748B]">
                  <span>Masuk: <MoneyDisplay amount={acc.totalIncome} /></span>
                  <span>Keluar: <MoneyDisplay amount={acc.totalExpense} /></span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cashflow Chart + Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1F2937]">Tren Arus Kas Bulanan</h2>
              <p className="text-xs text-[#64748B]">Perbandingan pemasukan dan pengeluaran terposting</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-[#2E765D] hover:underline"
            >
              Laporan Lengkap
            </button>
          </div>
          {summary.monthlyCashflow.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-[#64748B]">
              Belum ada transaksi buku kas untuk ditampilkan.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.monthlyCashflow} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000)}rb`}
                  />
                  <Tooltip
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="pemasukan" name="Pemasukan" fill="#2E765D" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pengeluaran" name="Pengeluaran" fill="#DC2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#1F2937]">Transaksi Terkini</h2>
            {canManageFinance && (
              <button
                type="button"
                onClick={() => onNavigate('payments')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#173C35] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Catat</span>
              </button>
            )}
          </div>

          {entries.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm text-[#64748B]">Belum ada mutasi kas tercatat.</p>
              <button
                type="button"
                onClick={() => onNavigate('households')}
                className="mt-3 px-3.5 py-2 rounded-lg bg-[#173C35] text-white text-xs font-medium"
              >
                Tambahkan Rumah Pertama
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {entries.map((entry) => (
                <div key={entry.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#1F2937] truncate">{entry.description}</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      {entry.cashAccountName} · {formatDateTimeId(entry.postedAt)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <MoneyDisplay
                      amount={entry.amount}
                      direction={entry.direction}
                      className={`text-xs font-semibold ${
                        entry.direction === 1 ? 'text-[#2E765D]' : 'text-[#DC2626]'
                      }`}
                    />
                    <div className="mt-0.5">
                      <StatusLabel status={entry.entryType === 'reversal' ? 'reversed' : 'posted'} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
