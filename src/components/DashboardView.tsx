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
  CalendarClock,
  ChevronRight,
  CreditCard,
  FileText,
  MapPin,
  Megaphone,
  MessageSquareWarning,
  Plus,
  Radio,
  Receipt,
  ShieldCheck,
  Siren,
  Wallet,
} from 'lucide-react';
import { apiJson } from '../lib/firebase.ts';
import { ACCOUNT_TYPE_LABELS, formatDateTimeId, formatRupiah, ROLE_LABELS } from '../lib/format.ts';
import type { SiagaSubTab } from './siaga/types.ts';
import { getClientSosWindowStatus } from './siaga/types.ts';
import { useSiagaRealtime } from '../hooks/useSiagaRealtime.ts';
import { DashboardSkeleton } from './Skeletons.tsx';
import {
  AnimatedMoneyDisplay,
  AnimatedNumber,
  ConfirmDialog,
  EmptyState,
  GreenBotanicalBackdrop,
  IconBadge,
  MiniSparkline,
  MoneyDisplay,
  StatusLabel,
} from './UIPrimitives.tsx';

function getTimeGreetingId(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat Pagi';
  if (h < 15) return 'Selamat Siang';
  if (h < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export type AdminSection =
  | 'dashboard'
  | 'households'
  | 'house_map'
  | 'letters'
  | 'complaints'
  | 'guests'
  | 'polls'
  | 'inventory'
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
  defaultChannelAdminOnly: boolean;
  myGroupRole: string;
  myCanPtt: boolean;
  myIsMutedByAdmin: boolean;
}

export const DashboardView: React.FC<{
  role: string;
  userName?: string;
  tenantName?: string;
  tenantLogoUrl?: string | null;
  onNavigate: (section: AdminSection, siagaSubTab?: SiagaSubTab) => void;
  siagaRealtime?: ReturnType<typeof useSiagaRealtime>;
}> = ({ role, userName, tenantName, tenantLogoUrl, onNavigate, siagaRealtime }) => {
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
  const [sosWindow, setSosWindow] = useState(() => getClientSosWindowStatus());
  const pttHoldStreamRef = useRef<MediaStream | null>(null);
  const pttHoldCtxRef = useRef<AudioContext | null>(null);
  const pttHoldPreCtxRef = useRef<AudioContext | null>(null);
  const pttHoldAwaitingMicRef = useRef<boolean>(false);
  const pttHoldSeqRef = useRef<number>(0);
  const pttHoldStateRef = useRef<'IDLE' | 'REQUESTING' | 'TRANSMITTING' | 'STOPPING'>('IDLE');
  const pttHoldUserPressingRef = useRef<boolean>(false);
  const pttHoldClientSessionRef = useRef<string | null>(null);
  const pttHoldTimeoutRef = useRef<number | null>(null);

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
            groups?: Array<{
              id: string;
              myMembership?: { groupRole?: string; canPtt?: boolean; isMutedByAdmin?: boolean } | null;
              channels?: Array<{ id: string; pttAdminOnly?: boolean }>;
            }>;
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
          const firstGroup = groups[0];
          const firstChannel = firstGroup?.channels?.[0];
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
            defaultGroupId: firstGroup?.id ?? null,
            defaultChannelId: firstChannel?.id ?? null,
            defaultChannelAdminOnly: firstChannel ? firstChannel.pttAdminOnly !== false : true,
            myGroupRole: firstGroup?.myMembership?.groupRole ?? 'member',
            myCanPtt: firstGroup?.myMembership?.canPtt ?? true,
            myIsMutedByAdmin: firstGroup?.myMembership?.isMutedByAdmin ?? false,
          });
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan dashboard.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    const winTimer = window.setInterval(() => {
      setSosWindow(getClientSosWindowStatus());
    }, 30_000);
    return () => {
      active = false;
      window.clearInterval(winTimer);
    };
  }, []);

  // Dashboard quick-hold Walkie-Talkie strict state machine (mic opens ONLY after server ptt.granted)
  useEffect(() => {
    const cleanupQuickMic = () => {
      if (pttHoldTimeoutRef.current !== null) {
        window.clearTimeout(pttHoldTimeoutRef.current);
        pttHoldTimeoutRef.current = null;
      }
      if (pttHoldStreamRef.current) {
        pttHoldStreamRef.current.getTracks().forEach((t) => t.stop());
        pttHoldStreamRef.current = null;
      }
      if (pttHoldCtxRef.current) {
        void pttHoldCtxRef.current.close().catch(() => {});
        pttHoldCtxRef.current = null;
      }
    };

    const stopOnBlur = () => {
      if (pttHoldAwaitingMicRef.current) return;
      if (pttHoldStateRef.current === 'IDLE') return;
      pttHoldUserPressingRef.current = false;
      const sess = pttHoldClientSessionRef.current;
      pttHoldClientSessionRef.current = null;
      pttHoldStateRef.current = 'IDLE';
      setHoldingTalkie(false);
      cleanupQuickMic();
      if (siagaRealtime && siagaSummary?.defaultChannelId) {
        siagaRealtime.sendWsEvent('ptt.stopped', {
          channel_id: siagaSummary.defaultChannelId,
          ...(sess ? { client_session_id: sess } : {}),
        });
      }
    };

    window.addEventListener('blur', stopOnBlur);
    const onVis = () => { if (document.hidden) stopOnBlur(); };
    document.addEventListener('visibilitychange', onVis);

    const unsub = siagaRealtime?.subscribe((env) => {
      if (env.event === 'ptt.granted') {
        const chId = String(env.data.channel_id ?? '');
        const clientSess = String(env.data.client_session_id ?? '');
        const serverSess = String(env.data.ptt_session_id ?? '');
        if (pttHoldTimeoutRef.current !== null) {
          window.clearTimeout(pttHoldTimeoutRef.current);
          pttHoldTimeoutRef.current = null;
        }
        const matches =
          chId === siagaSummary?.defaultChannelId &&
          pttHoldStateRef.current === 'REQUESTING' &&
          pttHoldUserPressingRef.current &&
          (!clientSess || clientSess === pttHoldClientSessionRef.current);

        if (!matches) {
          if (clientSess && clientSess === pttHoldClientSessionRef.current) {
            siagaRealtime.sendWsEvent('ptt.stopped', { channel_id: chId, client_session_id: clientSess });
          }
          return;
        }

        pttHoldStateRef.current = 'TRANSMITTING';
        setHoldingTalkie(true);
        void (async () => {
          try {
            pttHoldAwaitingMicRef.current = true;
            const stream = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            });
            pttHoldAwaitingMicRef.current = false;
            if (pttHoldStateRef.current !== 'TRANSMITTING' || !pttHoldUserPressingRef.current) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            pttHoldStreamRef.current = stream;
            const AudioCtx =
              window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;
            let ctx = pttHoldPreCtxRef.current;
            pttHoldPreCtxRef.current = null;
            if (!ctx || ctx.state === 'closed') {
              ctx = new AudioCtx();
            }
            if (ctx.state === 'suspended') {
              await ctx.resume().catch(() => {});
            }
            pttHoldCtxRef.current = ctx;
            const src = ctx.createMediaStreamSource(stream);
            const proc = ctx.createScriptProcessor(4096, 1, 1);
            const silent = ctx.createGain();
            silent.gain.value = 0;
            const pending: number[] = [];
            pttHoldSeqRef.current = 0;
            proc.onaudioprocess = (ev) => {
              if (pttHoldStateRef.current !== 'TRANSMITTING' || !pttHoldUserPressingRef.current) return;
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
                  const boosted = batch[j] * 1.45;
                  const limited = Math.abs(boosted) > 0.75 ? Math.tanh(boosted) * 0.96 : boosted;
                  const cl = Math.max(-1, Math.min(1, limited));
                  int16[j] = cl < 0 ? cl * 0x8000 : cl * 0x7fff;
                }
                const bytes = new Uint8Array(int16.buffer);
                let bin = '';
                for (let j = 0; j < bytes.length; j += 1) bin += String.fromCharCode(bytes[j]);
                pttHoldSeqRef.current += 1;
                siagaRealtime.sendWsEvent('ptt.audio_chunk', {
                  packet_id: `${serverSess || clientSess}:${pttHoldSeqRef.current}:${Math.random().toString(36).slice(2, 8)}`,
                  client_session_id: pttHoldClientSessionRef.current ?? undefined,
                  channel_id: chId,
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
            pttHoldAwaitingMicRef.current = false;
            setSiagaNotice('Izin mikrofon tidak tersedia di browser.');
            stopOnBlur();
          }
        })();
      } else if (env.event === 'ptt.denied') {
        const clientSess = String(env.data.client_session_id ?? '');
        if (pttHoldStateRef.current === 'REQUESTING' && (!clientSess || clientSess === pttHoldClientSessionRef.current)) {
          stopOnBlur();
          setSiagaNotice('Kanal sedang digunakan pembicara lain atau dibatasi.');
        }
      } else if (env.event === 'ptt.stopped') {
        const clientSess = String(env.data.client_session_id ?? '');
        if (pttHoldStateRef.current !== 'IDLE' && clientSess && clientSess === pttHoldClientSessionRef.current) {
          pttHoldUserPressingRef.current = false;
          pttHoldClientSessionRef.current = null;
          pttHoldStateRef.current = 'IDLE';
          setHoldingTalkie(false);
          cleanupQuickMic();
        }
      }
    });

    return () => {
      window.removeEventListener('blur', stopOnBlur);
      document.removeEventListener('visibilitychange', onVis);
      unsub?.();
      stopOnBlur();
    };
  }, [siagaRealtime, siagaSummary?.defaultChannelId]);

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

  const displayName = userName?.trim() || 'Pengurus RT';
  const roleLabel = ROLE_LABELS[role] || 'Pengurus RT';

  return (
    <div className="space-y-6">
      {/* Clean Green Welcome Hero Card (No buttons inside, botanical neighborhood pattern) */}
      <section
        aria-label="Sambutan Beranda"
        className="rukunin-stagger-item rukunin-stagger-1 relative overflow-hidden rounded-2xl bg-[#173C35] bg-gradient-to-br from-[#173C35] via-[#1c4a41] to-[#235c51] text-white p-6 sm:p-7 border border-[#2E765D]/35"
      >
        <GreenBotanicalBackdrop variant="hero" />
        <div className="relative z-10 max-w-2xl flex items-start gap-4">
          {tenantLogoUrl && (
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/95 border border-white/40 p-1.5 flex items-center justify-center shrink-0 shadow-md overflow-hidden">
              <img src={tenantLogoUrl} alt={tenantName || 'Logo RT'} className="max-w-full max-h-full object-contain" />
            </div>
          )}
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#A7F3D0]">
              <span>{tenantName || 'Lingkungan RuangRT'}</span>
              <span className="text-white/40">•</span>
              <span className="inline-flex items-center rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {roleLabel}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {getTimeGreetingId()}, {displayName}
            </h1>
            <p className="text-sm text-white/85 leading-relaxed">
              Selamat datang di Beranda {tenantName || 'RuangRT'}. Pantau kas, warga, ronda, dan keamanan lingkungan hijau Anda dari satu tempat.
            </p>
          </div>
        </div>
      </section>

      {/* Menu Aksi Cepat Prioritas RT */}
      <section className="rukunin-stagger-item rukunin-stagger-2 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#2E7D5B]">
            Aksi Cepat Prioritas
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'SOS Darurat', icon: Siren, danger: true, onClick: () => onNavigate('siaga', 'sos') },
            { label: 'Walkie-Talkie', icon: Radio, onClick: () => onNavigate('siaga', 'ptt') },
            { label: 'Pembayaran Iuran', icon: CreditCard, onClick: () => onNavigate('payments') },
            { label: 'Surat Pengantar', icon: FileText, onClick: () => onNavigate('letters') },
            { label: 'Peta Rumah Warga', icon: MapPin, onClick: () => onNavigate('house_map') },
            { label: 'Check-in Ronda', icon: CalendarClock, onClick: () => onNavigate('siaga', 'ronda') },
            { label: 'Lapor Warga', icon: MessageSquareWarning, onClick: () => onNavigate('complaints') },
            { label: 'Pengumuman RT', icon: Megaphone, onClick: () => onNavigate('announcements') },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={`rukunin-card-interactive rukunin-card-action rounded-2xl border p-3.5 text-left flex items-center gap-3 cursor-pointer ${
                  item.danger ? 'border-[#FCA5A5]/70 bg-[#FEF2F2]' : 'bg-white'
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    item.danger ? 'bg-[#DC2626] text-white' : 'bg-[#D6F7E8] text-[#0E3B2E]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${item.danger ? 'text-white' : 'text-[#2E7D5B]'}`} />
                </span>
                <span className={`text-xs font-bold leading-tight ${item.danger ? 'text-[#991B1B]' : 'text-[#0E3B2E]'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Actionable pending queue alert */}
      {(pendingPaymentsCount > 0 || pendingExpensesCount > 0) && (
        <div className="rukunin-stagger-item rukunin-stagger-2 rounded-xl border border-[#D97706]/30 bg-amber-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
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

      {/* RuangRT Siaga Integrated Control Panel */}
      {(() => {
        const hasActiveSos = Boolean(siagaSummary && siagaSummary.activeSosCount > 0);
        const onlineCount = siagaRealtime?.onlineUsers.length || siagaSummary?.onlineCount || 0;
        const isBroadcastSpeaker =
          role === 'rt_chair' ||
          role === 'staff' ||
          role === 'treasurer' ||
          siagaSummary?.myGroupRole === 'group_admin' ||
          siagaSummary?.myGroupRole === 'coordinator';
        const isChannelAdminOnly = siagaSummary?.defaultChannelAdminOnly ?? true;
        const canQuickTalkie =
          (!isChannelAdminOnly || isBroadcastSpeaker) &&
          (isBroadcastSpeaker || Boolean(siagaSummary?.myCanPtt && !siagaSummary?.myIsMutedByAdmin));
        const startHoldTalkie = () => {
          if (!canQuickTalkie) {
            setSiagaNotice('Mode Channel aktif: hanya Pengurus RT yang dapat berbicara di Walkie-Talkie.');
            return;
          }
          if (pttHoldStateRef.current !== 'IDLE') return;
          if (!siagaRealtime || !siagaSummary?.defaultGroupId || !siagaSummary.defaultChannelId) {
            onNavigate('siaga', 'ptt');
            return;
          }
          try {
            const AudioCtx =
              window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (AudioCtx) {
              if (!pttHoldPreCtxRef.current || pttHoldPreCtxRef.current.state === 'closed') {
                pttHoldPreCtxRef.current = new AudioCtx();
              }
              if (pttHoldPreCtxRef.current.state === 'suspended') {
                void pttHoldPreCtxRef.current.resume().catch(() => {});
              }
            }
          } catch {
            // Ignore
          }
          const clientSessionId =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `dash-${Date.now()}`;
          pttHoldUserPressingRef.current = true;
          pttHoldStateRef.current = 'REQUESTING';
          pttHoldClientSessionRef.current = clientSessionId;
          setSiagaNotice(null);

          const sent = siagaRealtime.sendWsEvent('ptt.request', {
            group_id: siagaSummary.defaultGroupId,
            channel_id: siagaSummary.defaultChannelId,
            priority: 'normal',
            client_session_id: clientSessionId,
          });
          if (!sent) {
            pttHoldUserPressingRef.current = false;
            pttHoldStateRef.current = 'IDLE';
            pttHoldClientSessionRef.current = null;
            setSiagaNotice('Koneksi Siaga sedang offline.');
            return;
          }
          if (pttHoldTimeoutRef.current !== null) window.clearTimeout(pttHoldTimeoutRef.current);
          pttHoldTimeoutRef.current = window.setTimeout(() => {
            if (pttHoldStateRef.current === 'REQUESTING' && pttHoldClientSessionRef.current === clientSessionId) {
              stopHoldTalkie();
              setSiagaNotice('Permintaan bicara timeout. Periksa koneksi jaringan.');
            }
          }, 5000);
        };

        const stopHoldTalkie = () => {
          pttHoldUserPressingRef.current = false;
          if (pttHoldStateRef.current === 'IDLE' || pttHoldStateRef.current === 'STOPPING') return;
          pttHoldStateRef.current = 'STOPPING';
          const sess = pttHoldClientSessionRef.current;
          pttHoldClientSessionRef.current = null;
          setHoldingTalkie(false);
          if (pttHoldTimeoutRef.current !== null) {
            window.clearTimeout(pttHoldTimeoutRef.current);
            pttHoldTimeoutRef.current = null;
          }
          if (pttHoldStreamRef.current) {
            pttHoldStreamRef.current.getTracks().forEach((t) => t.stop());
            pttHoldStreamRef.current = null;
          }
          if (pttHoldCtxRef.current) {
            void pttHoldCtxRef.current.close().catch(() => {});
            pttHoldCtxRef.current = null;
          }
          if (siagaRealtime && siagaSummary?.defaultChannelId) {
            siagaRealtime.sendWsEvent('ptt.stopped', {
              channel_id: siagaSummary.defaultChannelId,
              ...(sess ? { client_session_id: sess } : {}),
            });
          }
          pttHoldStateRef.current = 'IDLE';
        };

        const triggerQuickSos = async () => {
          const latestWindow = getClientSosWindowStatus();
          setSosWindow(latestWindow);
          if (!latestWindow.isOpen) {
            setConfirmSosOpen(false);
            setSiagaNotice(
              `Pengiriman SOS dibuka pukul 08:00–17:00 WIB (saat ini ${latestWindow.currentTimeWib} WIB). Gunakan Chat Siaga di luar jam tersebut.`,
            );
            return;
          }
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
              aria-label="RuangRT Siaga"
              className={`rukunin-stagger-item rukunin-stagger-2 rukunin-card-interactive rounded-2xl border p-5 sm:p-6 space-y-4 ${
                hasActiveSos
                  ? 'rukunin-card-emergency rukunin-emergency-active rukunin-motif-alert'
                  : 'rukunin-card-info rukunin-motif-siaga bg-white'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <IconBadge tone={hasActiveSos ? 'red' : 'emerald'} size="lg">
                    {hasActiveSos ? <Siren className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
                  </IconBadge>
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#2E765D]">
                      <span>RuangRT Siaga</span>
                      {hasActiveSos && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#DC2626] px-2.5 py-0.5 text-[11px] font-bold text-white">
                          <Siren className="w-3 h-3" />
                          {siagaSummary?.activeSosCount} Darurat Aktif
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#173C35]">
                      {hasActiveSos
                        ? `${siagaSummary?.latestSosTitle || 'Sinyal SOS'} (${siagaSummary?.latestSosSender || 'Warga'})`
                        : 'Komunikasi & Keamanan Warga'}
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('siaga', 'overview')}
                  className="self-start sm:self-center rukunin-btn-secondary px-3.5 py-2 text-xs shrink-0 cursor-pointer"
                >
                  <span>Buka Modul Siaga</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Status Metrics Strip */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4 border-y border-[#E2E8F0] py-3">
                <div>
                  <p className="text-[11px] text-[#64748B]">Grup Aktif</p>
                  <p className="text-base sm:text-lg font-bold tabular-nums text-[#173C35]">
                    <AnimatedNumber value={siagaSummary?.groupCount ?? 0} />
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Anggota Online</p>
                  <p className="text-base sm:text-lg font-bold tabular-nums text-[#2E765D]">
                    <AnimatedNumber value={onlineCount} />
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#64748B]">Laporan Darurat</p>
                  <p className={`text-base sm:text-lg font-bold tabular-nums ${hasActiveSos ? 'text-[#DC2626]' : 'text-[#173C35]'}`}>
                    <AnimatedNumber value={siagaSummary?.activeSosCount ?? 0} />
                  </p>
                </div>
              </div>

              {siagaNotice && (
                <div className="rounded-lg border border-[#2E765D]/30 bg-[#ECFDF5] px-3 py-2 text-xs text-[#173C35] flex items-center justify-between gap-2">
                  <span>{siagaNotice}</span>
                  <button type="button" onClick={() => setSiagaNotice(null)} className="underline text-[#2E765D] font-semibold">
                    Tutup
                  </button>
                </div>
              )}

              {/* Upgraded Two Tactical Action Cards: Walkie-Talkie & SOS */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    if (!canQuickTalkie) return;
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // Ignore
                    }
                    void startHoldTalkie();
                  }}
                  onClick={() => {
                    if (!canQuickTalkie) onNavigate('siaga', 'ptt');
                  }}
                  onPointerUp={stopHoldTalkie}
                  onPointerCancel={stopHoldTalkie}
                  onLostPointerCapture={stopHoldTalkie}
                  onContextMenu={(e) => e.preventDefault()}
                  className={`group relative overflow-hidden select-none touch-none text-left rounded-2xl border p-4 sm:p-5 flex items-center justify-between gap-3 transition-all duration-200 cursor-pointer shadow-sm ${
                    !canQuickTalkie
                      ? 'bg-gradient-to-br from-[#235348] to-[#1A3F37] border-[#4B8B76]/35'
                      : holdingTalkie
                        ? 'bg-gradient-to-br from-[#1C5544] to-[#153F33] border-[#6EE7B7] ring-2 ring-[#6EE7B7]/40 scale-[0.99]'
                        : 'bg-gradient-to-br from-[#2E7D63] via-[#276B55] to-[#1F5644] hover:brightness-105 border-[#5BA88E]/40'
                  }`}
                >
                  {/* Subtle acoustic wave motif */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 120 80"
                    className="pointer-events-none absolute right-0 bottom-0 h-20 w-28 opacity-20"
                  >
                    <circle cx="98" cy="40" r="18" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
                    <circle cx="98" cy="40" r="32" fill="none" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="4 4" />
                    <circle cx="98" cy="40" r="46" fill="none" stroke="#FFFFFF" strokeWidth="1" />
                  </svg>
                  <div className="relative z-10 flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-xl border border-white/25 bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0 transition-transform ${
                        holdingTalkie ? 'scale-105 bg-white/25' : 'group-hover:scale-105'
                      }`}
                    >
                      <Radio className={`w-6 h-6 text-white ${holdingTalkie ? 'animate-pulse' : ''}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#6EE7B7] shrink-0" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#D1FAE5]">
                          {!canQuickTalkie ? 'Mode Dengar' : holdingTalkie ? 'On Air · Siaran' : 'Siap Siaran'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm sm:text-base font-bold text-white leading-tight">
                        {holdingTalkie ? 'Sedang Menyiarkan...' : 'Walkie-Talkie'}
                      </p>
                      <p className="mt-0.5 text-xs text-white/85 truncate">
                        {!canQuickTalkie
                          ? 'Kanal siaran Pengurus RT'
                          : holdingTalkie
                            ? 'Lepas tombol untuk selesai'
                            : 'Tahan untuk bicara langsung ke warga'}
                      </p>
                    </div>
                  </div>
                  <span
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onNavigate('siaga', 'ptt');
                    }}
                    className="relative z-10 rounded-lg border border-white/25 bg-white/15 hover:bg-white/25 px-3 py-1.5 text-[11px] font-bold text-white shrink-0"
                  >
                    Buka
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (sosWindow.isOpen) {
                      setConfirmSosOpen(true);
                    } else {
                      onNavigate('siaga', 'chat');
                    }
                  }}
                  className={`group relative overflow-hidden text-left rounded-2xl border p-4 sm:p-5 flex items-center justify-between gap-3 transition-all duration-200 cursor-pointer shadow-sm ${
                    sosWindow.isOpen
                      ? 'bg-gradient-to-br from-[#D94B4B] via-[#C63D3D] to-[#A62E2E] hover:brightness-105 border-[#FCA5A5]/35'
                      : 'bg-gradient-to-br from-[#475569] to-[#334155] hover:brightness-105 border-white/15'
                  }`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 120 80"
                    className="pointer-events-none absolute right-0 bottom-0 h-20 w-28 opacity-20"
                  >
                    <circle cx="98" cy="40" r="20" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
                    <circle cx="98" cy="40" r="36" fill="none" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="3 4" />
                  </svg>
                  <div className="relative z-10 flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-xl border border-white/25 bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <Siren className={`w-6 h-6 text-white ${hasActiveSos ? 'animate-pulse' : ''}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            sosWindow.isOpen ? 'bg-[#FECACA]' : 'bg-[#CBD5E1]'
                          }`}
                        />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-white/90">
                          {sosWindow.isOpen ? 'Darurat · Aktif 24 Jam' : `Tutup · ${sosWindow.currentTimeWib} WIB`}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm sm:text-base font-bold text-white leading-tight">
                        {sosWindow.isOpen ? 'SOS Darurat' : 'SOS di Luar Jam'}
                      </p>
                      <p className="mt-0.5 text-xs text-white/85 truncate">
                        {sosWindow.isOpen
                          ? 'Ketuk untuk kirim sinyal peringatan RT'
                          : 'Ketuk untuk koordinasi lewat Chat Siaga'}
                      </p>
                    </div>
                  </div>
                  {hasActiveSos ? (
                    <span className="relative z-10 rounded-full bg-white text-[#B91C1C] px-2.5 py-1 text-xs font-extrabold shrink-0 tabular-nums shadow-xs">
                      {siagaSummary?.activeSosCount} Aktif
                    </span>
                  ) : (
                    <span className="relative z-10 rounded-lg border border-white/25 bg-white/15 px-3 py-1.5 text-[11px] font-bold text-white shrink-0">
                      {sosWindow.isOpen ? 'Siaga' : 'Chat'}
                    </span>
                  )}
                </button>
              </div>
            </section>

            <ConfirmDialog
              open={confirmSosOpen}
              title="Konfirmasi Kirim SOS Darurat?"
              description="Sinyal peringatan darurat akan disiarkan langsung ke seluruh anggota grup RuangRT Siaga yang aktif."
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
        <div className="rukunin-stagger-item rukunin-stagger-3 rukunin-card-interactive relative overflow-hidden rounded-2xl border border-[#2E765D]/45 bg-[#173C35] bg-gradient-to-br from-[#173C35] via-[#1b463e] to-[#235c51] text-white p-5">
          <GreenBotanicalBackdrop variant="compact" />
          <div className="relative z-10 flex flex-col justify-between h-full gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white/80">Saldo Kas Gabungan</span>
              <IconBadge tone="glass" size="sm">
                <Wallet className="w-4 h-4" />
              </IconBadge>
            </div>
            <div>
              <div className="text-2xl font-bold tracking-tight">
                <AnimatedMoneyDisplay amount={summary.totalBalance} />
              </div>
              <p className="mt-1.5 text-xs text-white/75">
                {summary.cashAccounts.length} akun kas aktif
              </p>
            </div>
          </div>
        </div>

        <div className="rukunin-stagger-item rukunin-stagger-4 rukunin-card-interactive rukunin-card-stat rukunin-motif-finance rounded-2xl border bg-white p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#52605A]">Total Pemasukan</span>
            <IconBadge tone="emerald" size="sm">
              <ArrowDownRight className="w-4 h-4 text-[#2E765D]" />
            </IconBadge>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="text-2xl font-bold tracking-tight text-[#1E6B52]">
                <AnimatedMoneyDisplay amount={summary.totalIncome} />
              </div>
              <p className="mt-1 text-xs text-[#64748B]">Terposting di buku kas</p>
            </div>
            <MiniSparkline
              values={summary.monthlyCashflow.map((m) => m.pemasukan)}
              color="#53947B"
            />
          </div>
        </div>

        <div className="rukunin-stagger-item rukunin-stagger-5 rukunin-card-interactive rukunin-card-stat rukunin-motif-alert rounded-2xl border bg-white p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#52605A]">Total Pengeluaran</span>
            <IconBadge tone="red" size="sm">
              <ArrowUpRight className="w-4 h-4 text-[#DC2626]" />
            </IconBadge>
          </div>
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="text-2xl font-bold tracking-tight text-[#C81E1E]">
                <AnimatedMoneyDisplay amount={summary.totalExpense} />
              </div>
              <p className="mt-1 text-xs text-[#64748B]">Persetujuan terposting</p>
            </div>
            <MiniSparkline
              values={summary.monthlyCashflow.map((m) => m.pengeluaran)}
              color="#DF7C7C"
            />
          </div>
        </div>

        <div className="rukunin-stagger-item rukunin-stagger-6 rukunin-card-interactive rukunin-card-stat rounded-2xl border bg-white p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#52605A]">Tunggakan Tagihan</span>
            <IconBadge tone="amber" size="sm">
              <Receipt className="w-4 h-4 text-[#D97706]" />
            </IconBadge>
          </div>
          <div>
            <div className="text-2xl font-bold tracking-tight text-[#173C35]">
              <AnimatedMoneyDisplay amount={summary.invoiceStats.totalOutstanding} />
            </div>
            <div className="mt-2.5 space-y-1.5">
              <div className="h-2.5 w-full rounded-full bg-[#E5EEE9] dark:bg-[#273833] overflow-hidden">
                <div
                  className="h-full bg-[#2E8B6E] rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${collectionPct}%` }}
                />
              </div>
              <p className="text-xs text-[#475569] font-mono-tabular">
                <strong className="text-[#173C35]">{collectionPct}%</strong> tertagih · {summary.invoiceStats.paidCount} lunas · {summary.invoiceStats.overdueCount} telat
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Per Cash Account Balances */}
      <div className="rukunin-stagger-item rukunin-stagger-7">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold tracking-tight text-[#173C35]">Saldo per Akun Kas</h2>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E765D] hover:underline"
          >
            <span>Lihat Buku Kas</span>
            <ChevronRight className="w-3.5 h-3.5" />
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
                className="rukunin-card-interactive rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      {ACCOUNT_TYPE_LABELS[acc.accountType] ?? acc.accountType}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-[#173C35]">{acc.name}</p>
                  </div>
                  <IconBadge tone="emerald" size="sm">
                    <Wallet className="w-3.5 h-3.5 text-[#2E765D]" />
                  </IconBadge>
                </div>
                <div className="mt-3.5 text-xl font-bold tracking-tight text-[#173C35]">
                  <AnimatedMoneyDisplay amount={acc.currentBalance} />
                </div>
                <div className="mt-3 pt-2.5 border-t border-[#E8EFEA] flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#2E765D] font-medium">
                    +<MoneyDisplay amount={acc.totalIncome} />
                  </span>
                  <span className="text-[#DC2626] font-medium">
                    -<MoneyDisplay amount={acc.totalExpense} />
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cashflow Chart + Recent Transactions */}
      <div className="rukunin-stagger-item rukunin-stagger-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rukunin-card-finance rounded-2xl border bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-[#173C35]">Grafik Pemasukan, Pengeluaran &amp; Tagihan</h2>
              <p className="text-xs text-[#64748B] mt-0.5">Perbandingan arus kas bulanan terposting dan status realisasi tagihan</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-[#2E765D] hover:underline shrink-0"
            >
              Laporan Lengkap →
            </button>
          </div>

          {/* Clear Legend + Tagihan Realization Bar (Clean surface, zero overlapping pattern) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F2937]">
                <span className="w-3 h-3 rounded-xs bg-[#2E8B6E] inline-block" />
                Pemasukan
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F2937]">
                <span className="w-3 h-3 rounded-xs bg-[#DC5A5A] inline-block" />
                Pengeluaran
              </span>
            </div>
            <span className="text-[11px] font-semibold font-mono-tabular text-[#52605A]">
              Tagihan Tertagih: <strong className="text-[#2E765D]">{collectionPct}%</strong> ({formatRupiah(summary.invoiceStats.totalCollected)})
            </span>
          </div>

          {summary.monthlyCashflow.length === 0 ? (
            <div className="h-60 rounded-xl border border-dashed border-[#D6E2DC] flex items-center justify-center text-sm text-[#64748B]">
              Belum ada transaksi buku kas untuk ditampilkan.
            </div>
          ) : (
            <div className="rukunin-chart-surface h-64 w-full rounded-xl border border-[#E2ECE7] bg-white p-2 sm:p-3">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.monthlyCashflow} margin={{ top: 10, right: 12, left: 4, bottom: 2 }} barGap={6}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid, #E2E8F0)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'var(--chart-tick, #475569)', fontWeight: 600 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--chart-tick, #475569)', fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tickFormatter={(v) => {
                      const n = Number(v);
                      if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}jt`;
                      return `${Math.round(n / 1000)}rb`;
                    }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(46, 139, 110, 0.08)' }}
                    formatter={(value) => formatRupiah(Number(value ?? 0))}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid var(--border-strong)',
                      backgroundColor: 'var(--surface-card)',
                      color: 'var(--chart-tooltip-text, #1F2937)',
                      boxShadow: 'var(--shadow-card-hover)',
                      fontSize: '12px',
                      fontWeight: 600,
                    }}
                    labelStyle={{ color: 'var(--chart-tooltip-text, #173C35)', fontWeight: 700, marginBottom: '4px' }}
                  />
                  <Bar dataKey="pemasukan" name="Pemasukan" fill="#2E8B6E" maxBarSize={34} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="pengeluaran" name="Pengeluaran" fill="#DC5A5A" maxBarSize={34} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rukunin-card-info rukunin-motif-community rounded-2xl border bg-white p-5 sm:p-6 flex flex-col">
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
