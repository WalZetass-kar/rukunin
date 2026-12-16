import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileBarChart2,
  Home,
  ImagePlus,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  QrCode,
  Radio,
  Receipt,
  Save,
  ShieldCheck,
  Siren,
  SlidersHorizontal,
  User,
  Users,
  X,
} from 'lucide-react';
import { apiJson, logOut } from '../lib/firebase.ts';
import { CHANNEL_LABELS, formatDateId, formatDateTimeId, formatRupiah, ROLE_LABELS } from '../lib/format.ts';
import { uploadImageAndGetUrl } from '../lib/image.ts';
import { RukuninLogo } from './RukuninLogo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { ReportsView } from './ReportsView.tsx';
import { SiagaWorkspace } from './siaga/SiagaWorkspace.tsx';
import { GlobalSiagaFloatingBar } from './siaga/GlobalSiagaFloatingBar.tsx';
import type { SiagaSubTab } from './siaga/types.ts';
import { useGlobalSiagaAudio } from '../hooks/useGlobalSiagaAudio.ts';
import { ResidentPortalSkeleton } from './Skeletons.tsx';
import { ConfirmDialog, EmptyState, Modal, MoneyDisplay, StatusLabel } from './UIPrimitives.tsx';

interface ResidentPortalData {
  resident: {
    id: string;
    householdId: string;
    fullName: string;
    phone: string | null;
    relationship: string | null;
    houseCode: string;
    addressDetail: string | null;
  } | null;
  householdMembers?: Array<{
    id: string;
    fullName: string;
    relationship: string | null;
    isPrimaryPayer: boolean;
    status: string;
  }>;
  invoices: Array<{
    id: string;
    feeNameSnapshot: string;
    periodLabel: string;
    dueDate: string;
    amount: string;
    paidAmount: string;
    status: string;
  }>;
  payments: Array<{
    id: string;
    amount: string;
    channel: string;
    referenceNumber: string | null;
    proofLabel?: string | null;
    proofDataUrl?: string | null;
    rejectionReason?: string | null;
    status: string;
    paidAt: string;
    note: string | null;
    allocations?: Array<{
      invoiceId: string;
      amount: string;
      feeName: string;
      periodLabel: string;
    }>;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    category: string;
    publishedAt: string;
  }>;
  aggregateFinance: {
    totalBalance: string;
    totalIncome: string;
    totalExpense: string;
    cashAccounts: Array<{
      id: string;
      name: string;
      currentBalance: string;
    }>;
  };
  paymentSettings?: {
    qrisImageUrl: string | null;
    qrisLabel: string | null;
    bankAccountInfo: string | null;
  };
}

const RESIDENT_SIAGA_SUBMENU: Array<{
  id: SiagaSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Ringkasan Siaga', icon: ShieldCheck },
  { id: 'ptt', label: 'Walkie-Talkie (PTT)', icon: Radio },
  { id: 'sos', label: 'SOS Darurat', icon: Siren },
  { id: 'chat', label: 'Chat & Status Warga', icon: MessageSquare },
  { id: 'map', label: 'Peta & Lokasi', icon: MapPin },
  { id: 'governance', label: 'Perangkat Saya', icon: SlidersHorizontal },
];

const RESIDENT_SIAGA_SUBTABS = new Set<SiagaSubTab>(['overview', 'ptt', 'sos', 'chat', 'map', 'governance']);

type ResidentTab = 'home' | 'siaga' | 'bills' | 'reports' | 'notices' | 'profile';

const RESIDENT_TAB_TO_SEGMENT: Record<ResidentTab, string> = {
  home: 'beranda',
  siaga: 'siaga',
  bills: 'tagihan',
  reports: 'laporan',
  notices: 'pengumuman',
  profile: 'profil',
};

function parseResidentRoute(pathname: string): { tab: ResidentTab; siagaSubTab: SiagaSubTab; isCanonical: boolean } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (!clean.startsWith('/warga-portal')) {
    return { tab: 'home', siagaSubTab: 'overview', isCanonical: false };
  }
  const rest = clean.slice('/warga-portal'.length).replace(/^\/+/, '');
  if (!rest || rest === 'beranda') {
    return { tab: 'home', siagaSubTab: 'overview', isCanonical: rest === 'beranda' };
  }
  const [segment, sub] = rest.split('/');
  if (segment === 'tagihan') return { tab: 'bills', siagaSubTab: 'overview', isCanonical: true };
  if (segment === 'laporan') return { tab: 'reports', siagaSubTab: 'overview', isCanonical: true };
  if (segment === 'pengumuman') return { tab: 'notices', siagaSubTab: 'overview', isCanonical: true };
  if (segment === 'profil') return { tab: 'profile', siagaSubTab: 'overview', isCanonical: true };
  if (segment === 'siaga') {
    const validSub = sub && RESIDENT_SIAGA_SUBTABS.has(sub as SiagaSubTab) ? (sub as SiagaSubTab) : 'overview';
    return { tab: 'siaga', siagaSubTab: validSub, isCanonical: !sub || validSub === sub };
  }
  return { tab: 'home', siagaSubTab: 'overview', isCanonical: false };
}

function buildResidentPath(tab: ResidentTab, siagaSubTab: SiagaSubTab = 'overview'): string {
  if (tab === 'siaga') {
    return `/warga-portal/siaga/${siagaSubTab}`;
  }
  return `/warga-portal/${RESIDENT_TAB_TO_SEGMENT[tab]}`;
}

export const ResidentPortal: React.FC<{
  tenantId: string;
  tenantName: string;
  userEmail: string;
  userRole: string;
  onExitPreview?: () => void;
}> = ({ tenantId, tenantName, userEmail, userRole, onExitPreview }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const parsedRoute = useMemo(() => parseResidentRoute(location.pathname), [location.pathname]);
  const tab = parsedRoute.tab;
  const siagaSubTab = parsedRoute.siagaSubTab;
  const [siagaMenuOpen, setSiagaMenuOpen] = useState(() => tab === 'siaga');

  useEffect(() => {
    if (!parsedRoute.isCanonical) {
      navigate(buildResidentPath(parsedRoute.tab, parsedRoute.siagaSubTab), { replace: true });
    }
    if (parsedRoute.tab === 'siaga') {
      setSiagaMenuOpen(true);
    }
  }, [parsedRoute.isCanonical, parsedRoute.tab, parsedRoute.siagaSubTab, navigate]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const globalSiaga = useGlobalSiagaAudio(tenantId);
  const [billsSubTab, setBillsSubTab] = useState<'invoices' | 'history'>('invoices');
  const [data, setData] = useState<ResidentPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  // Resident payment confirmation modal state (supports single or multi-invoice batch)
  const [payingInvoices, setPayingInvoices] = useState<ResidentPortalData['invoices']>([]);
  const [payChannel, setPayChannel] = useState<'bank_transfer' | 'qris_manual' | 'cash'>('bank_transfer');
  const [payAmount, setPayAmount] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payProof, setPayProof] = useState('');
  const [payProofImage, setPayProofImage] = useState<string | null>(null);
  const [payNote, setPayNote] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);
  const [copiedPayField, setCopiedPayField] = useState<'amount' | 'bank' | null>(null);

  // Resident profile edit state
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadPortal = useCallback(() => {
    setLoading(true);
    apiJson<ResidentPortalData>('/api/v1/resident/portal')
      .then((res) => {
        setData(res);
        if (res.resident) {
          setProfileName(res.resident.fullName || '');
          setProfilePhone(res.resident.phone || '');
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat portal warga.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const pendingInvoiceIds = useMemo(() => {
    const ids = new Set<string>();
    for (const p of data?.payments ?? []) {
      if (p.status !== 'pending') continue;
      for (const a of p.allocations ?? []) {
        ids.add(a.invoiceId);
      }
    }
    return ids;
  }, [data?.payments]);

  const unpaidInvoices = useMemo(
    () => (data?.invoices ?? []).filter((i) => i.status !== 'paid' && i.status !== 'cancelled'),
    [data?.invoices],
  );

  const payableInvoices = useMemo(
    () =>
      unpaidInvoices.filter(
        (i) => Math.max(0, Number(i.amount) - Number(i.paidAmount)) > 0 && !pendingInvoiceIds.has(i.id),
      ),
    [pendingInvoiceIds, unpaidInvoices],
  );

  const totalUnpaid = unpaidInvoices.reduce(
    (sum, i) => sum + Math.max(0, Number(i.amount) - Number(i.paidAmount)),
    0,
  );

  const openPayModal = (targetInvoices: ResidentPortalData['invoices']) => {
    if (targetInvoices.length === 0) return;
    const totalRemaining = targetInvoices.reduce(
      (sum, inv) => sum + Math.max(0, Number(inv.amount) - Number(inv.paidAmount)),
      0,
    );
    setPayingInvoices(targetInvoices);
    setPayAmount(String(totalRemaining));
    setPayChannel(data?.paymentSettings?.qrisImageUrl ? 'qris_manual' : 'bank_transfer');
    setPayRef('');
    setPayProof('');
    setPayProofImage(null);
    setPayNote('');
    setPayError(null);
    setCopiedPayField(null);
  };

  const handleCopyPayValue = async (field: 'amount' | 'bank', value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedPayField(field);
      window.setTimeout(() => {
        setCopiedPayField((curr) => (curr === field ? null : curr));
      }, 2000);
    } catch {
      // Clipboard may be unavailable in insecure contexts; ignore silently.
    }
  };

  const handleReceiptFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPayError('Lampiran bukti harus berupa file gambar (JPG/PNG/WebP).');
      return;
    }
    try {
      const uploadedUrl = await uploadImageAndGetUrl(file, {
        maxDim: 1024,
        quality: 0.8,
        folder: 'payments',
      });
      setPayProofImage(uploadedUrl);
      if (!payProof.trim()) {
        setPayProof(`Foto bukti (${file.name.slice(0, 60)})`);
      }
      setPayError(null);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Gagal memproses foto bukti.');
    }
  };

  const handleSubmitResidentPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (payingInvoices.length === 0 || submittingPay) return;
    const isBatch = payingInvoices.length > 1;
    const expectedTotal = payingInvoices.reduce(
      (sum, inv) => sum + Math.max(0, Number(inv.amount) - Number(inv.paidAmount)),
      0,
    );
    const numAmount = isBatch ? expectedTotal : Number(payAmount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setPayError('Nominal pembayaran tidak valid.');
      return;
    }
    if (payChannel !== 'cash' && !payProofImage && !payProof.trim() && !payRef.trim()) {
      setPayError('Unggah foto bukti pembayaran atau isi keterangan bukti / nomor referensi.');
      return;
    }

    const allocations = isBatch
      ? payingInvoices.map((inv) => ({
          invoiceId: inv.id,
          amount: Math.max(0, Number(inv.amount) - Number(inv.paidAmount)),
        }))
      : [{ invoiceId: payingInvoices[0].id, amount: numAmount }];

    setSubmittingPay(true);
    setPayError(null);
    try {
      const idemp =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `res-pay-${Date.now()}`;
      await apiJson('/api/v1/resident/payments', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemp },
        body: JSON.stringify({
          amount: numAmount,
          channel: payChannel,
          referenceNumber: payRef.trim() || null,
          proofLabel: payProof.trim() || null,
          proofDataUrl: payProofImage,
          note: payNote.trim() || null,
          allocations,
        }),
      });
      setPayingInvoices([]);
      setNotice('Konfirmasi pembayaran terkirim dan menunggu verifikasi bendahara.');
      setBillsSubTab('history');
      loadPortal();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Gagal mengirim konfirmasi pembayaran.');
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      await apiJson('/api/v1/resident/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profileName.trim(),
          phone: profilePhone.trim() || null,
        }),
      });
      setProfileFeedback({ kind: 'ok', text: 'Profil warga berhasil diperbarui.' });
      loadPortal();
    } catch (err) {
      setProfileFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui profil.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const currentTabLabel = (() => {
    switch (tab) {
      case 'home':
        return 'Beranda Warga';
      case 'bills':
        return 'Tagihan & Riwayat';
      case 'reports':
        return 'Laporan Kas RT';
      case 'notices':
        return 'Pengumuman RT';
      case 'profile':
        return 'Profil Akun';
      case 'siaga':
        return RESIDENT_SIAGA_SUBMENU.find((s) => s.id === siagaSubTab)?.label ?? 'Rukunin Siaga';
    }
  })();

  const navigateResidentTab = (
    nextTab: ResidentTab,
    nextSiagaSub?: SiagaSubTab,
    closeDrawer = false,
  ) => {
    const resolvedSub = nextSiagaSub ?? (nextTab === 'siaga' ? siagaSubTab : 'overview');
    navigate(buildResidentPath(nextTab, resolvedSub));
    if (nextTab === 'siaga') {
      setSiagaMenuOpen(true);
    }
    if (closeDrawer) setMobileMenuOpen(false);
  };

  const renderResidentSidebarNav = (isMobile: boolean) => {
    const primaryItems: Array<{
      id: Exclude<typeof tab, 'siaga'>;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
    }> = [
      { id: 'home', label: 'Beranda', icon: Home },
      { id: 'bills', label: 'Tagihan & Riwayat', icon: Receipt, badge: unpaidInvoices.length },
      { id: 'reports', label: 'Laporan Kas RT', icon: FileBarChart2 },
      { id: 'notices', label: 'Pengumuman', icon: Megaphone },
      { id: 'profile', label: 'Profil Akun', icon: User },
    ];

    return (
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {primaryItems.slice(0, 1).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateResidentTab(item.id, undefined, isMobile)}
              className={`w-full ${isMobile ? 'min-h-[44px]' : ''} flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active ? 'bg-[#2E765D] text-white shadow-xs' : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="inline-flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
            </button>
          );
        })}

        {/* Rukunin Siaga Collapsible Submenu */}
        <div>
          <button
            type="button"
            aria-expanded={siagaMenuOpen}
            onClick={() => {
              const nextOpen = !siagaMenuOpen;
              setSiagaMenuOpen(nextOpen);
              if (nextOpen && tab !== 'siaga') {
                navigateResidentTab('siaga');
              }
            }}
            className={`w-full ${isMobile ? 'min-h-[44px]' : ''} flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              tab === 'siaga' ? 'bg-white/15 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-3">
              <Radio className="w-4 h-4 shrink-0" />
              <span>Rukunin Siaga</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 text-white/70 transition-transform duration-150 ${
                siagaMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {siagaMenuOpen && (
            <div className="mt-1 ml-5 pl-3 border-l border-white/15 space-y-1">
              {RESIDENT_SIAGA_SUBMENU.map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = tab === 'siaga' && siagaSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => navigateResidentTab('siaga', sub.id, isMobile)}
                    className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      isSubActive
                        ? 'bg-[#2E765D] text-white'
                        : 'text-white/75 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <SubIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{sub.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {primaryItems.slice(1).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateResidentTab(item.id, undefined, isMobile)}
              className={`w-full ${isMobile ? 'min-h-[44px]' : ''} flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                active ? 'bg-[#2E765D] text-white shadow-xs' : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="inline-flex items-center gap-3">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-white/15 text-[10px] font-bold tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F7F4] text-[#1F2937] flex pb-16 lg:pb-0">
      {/* Desktop Sidebar (#173C35 Forest, matching Pengurus sidebar) */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col bg-[#173C35] text-white shrink-0 sticky top-0 h-screen transition-all duration-200 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
        }`}
      >
        <div className={`h-16 flex items-center border-b border-white/10 ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-5'}`}>
          {!sidebarCollapsed && <RukuninLogo variant="dark" />}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            title={sidebarCollapsed ? 'Buka sidebar' : 'Tutup sidebar'}
            aria-label={sidebarCollapsed ? 'Buka sidebar' : 'Tutup sidebar'}
            className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="px-4 py-4 border-b border-white/10 space-y-1.5">
            <p className="text-[11px] font-medium text-white/60">
              Portal Warga {data?.resident?.houseCode ? `· ${data.resident.houseCode}` : ''}
            </p>
            <p className="text-xs font-semibold text-white truncate">{tenantName}</p>
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="mt-2 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-medium text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Mode Pengurus</span>
              </button>
            )}
          </div>
        )}

        <div
          className={
            sidebarCollapsed
              ? 'flex-1 overflow-y-auto [&_button_svg+span]:hidden [&_button>span:not(:has(svg))]:hidden [&_svg.lucide-chevron-down]:hidden [&_button]:justify-center [&_div.ml-5]:ml-0 [&_div.ml-5]:pl-0 [&_div.ml-5]:border-l-0'
              : 'flex-1 overflow-y-auto'
          }
        >
          {renderResidentSidebarNav(false)}
        </div>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="hidden" />
          <div className={`flex pt-1 ${sidebarCollapsed ? 'flex-col items-center gap-2' : 'items-center justify-between gap-2'}`}>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">
                  {data?.resident?.fullName || 'Warga'}
                </p>
                <p className="text-[11px] text-white/60 truncate">{userEmail}</p>
              </div>
            )}
            <div className={`flex items-center shrink-0 ${sidebarCollapsed ? 'flex-col gap-2' : 'gap-1'}`}>
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                title="Keluar"
                aria-label="Keluar dari akun"
                className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/45" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[82vw] bg-[#173C35] text-white flex flex-col h-full z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
              <RukuninLogo variant="dark" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 py-3 border-b border-white/10 space-y-1.5">
              <p className="text-xs font-semibold truncate">{tenantName}</p>
              <p className="text-[11px] text-white/70">
                Portal Warga {data?.resident?.houseCode ? `· ${data.resident.houseCode}` : ''}
              </p>
              {onExitPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onExitPreview();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Mode Pengurus</span>
                </button>
              )}
            </div>

            {renderResidentSidebarNav(true)}

            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setConfirmLogoutOpen(true);
                }}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg border border-white/20 text-xs font-medium text-white"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi warga"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-lg text-[#173C35] hover:bg-[#F5F7F4]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#64748B] truncate max-w-[220px]">{tenantName}</span>
              <span className="hidden sm:inline text-[#CBD5E1]">/</span>
              <span className="font-semibold text-[#173C35] truncate">{currentTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto space-y-6">
        {loading ? (
          <ResidentPortalSkeleton />
        ) : error || !data ? (
          <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 p-4 text-sm text-[#DC2626]">
            {error || 'Data portal warga tidak tersedia.'}
          </div>
        ) : (
          <>
            {tab === 'home' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-5">
                  <div className="rounded-2xl bg-gradient-to-br from-[#173C35] to-[#1d4c43] text-white p-6">
                    <p className="text-xs text-white/75">
                      {tenantName} {data.resident ? `· ${data.resident.houseCode}` : ''}
                    </p>
                    <h1 className="mt-1 text-xl font-bold tracking-tight">
                      {data.resident ? data.resident.fullName : 'Portal Warga'}
                    </h1>
                    <div className="mt-5 pt-4 border-t border-white/15 flex items-end justify-between gap-4">
                      <div>
                        <p className="text-xs text-white/75">Tagihan Rumah Tangga Belum Lunas</p>
                        <div className="mt-1 text-2xl sm:text-3xl font-bold">
                          <MoneyDisplay amount={totalUnpaid} />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setBillsSubTab('invoices');
                          navigateResidentTab('bills');
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2E765D] hover:bg-[#388d6f] transition-colors text-xs font-semibold text-white whitespace-nowrap"
                      >
                        Lihat {unpaidInvoices.length} Tagihan
                      </button>
                    </div>
                  </div>

                  {/* Integrated Rukunin Siaga Card */}
                  <div className="rounded-2xl bg-[#173C35] text-white p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">
                          Keamanan &amp; Tanggap Darurat
                        </p>
                        <h2 className="mt-0.5 text-base font-bold text-white">
                          Rukunin Siaga
                        </h2>
                        <p className="mt-1 text-xs text-white/75">
                          Komunikasi cepat warga, laporan darurat SOS, dan chat grup lingkungan.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateResidentTab('siaga', 'overview', false)}
                        className="shrink-0 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors"
                      >
                        Buka Panel
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => navigateResidentTab('siaga', 'ptt', false)}
                        className="min-h-[68px] rounded-xl bg-[#2E765D] hover:bg-[#388d6f] border border-white/15 p-3.5 text-left flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <span className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                          <Radio className="w-5 h-5 text-white" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-bold text-white">Walkie-Talkie</span>
                          <span className="block text-[11px] text-white/80 truncate">Bicara ke kanal RT</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateResidentTab('siaga', 'sos', false)}
                        className="min-h-[68px] rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] border border-white/15 p-3.5 text-left flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <span className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                          <Siren className="w-5 h-5 text-white" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-bold text-white">SOS Darurat</span>
                          <span className="block text-[11px] text-white/85 truncate">Sinyal &amp; lokasi</span>
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Menu Buttons Warga */}
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#52605A] mb-2.5">
                      Menu Cepat Warga
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        {
                          id: 'bills' as const,
                          label: 'Bayar Iuran',
                          sub: unpaidInvoices.length > 0 ? `${unpaidInvoices.length} tagihan aktif` : 'Semua lunas',
                          icon: Receipt,
                          badge: unpaidInvoices.length,
                          onClick: () => {
                            setBillsSubTab('invoices');
                            navigateResidentTab('bills');
                          },
                        },
                        {
                          id: 'notices' as const,
                          label: 'Pengumuman',
                          sub: `${data.announcements.length} info RT`,
                          icon: Megaphone,
                          badge: 0,
                          onClick: () => navigateResidentTab('notices'),
                        },
                        {
                          id: 'reports' as const,
                          label: 'Laporan Kas',
                          sub: 'Transparansi RT',
                          icon: FileBarChart2,
                          badge: 0,
                          onClick: () => navigateResidentTab('reports'),
                        },
                        {
                          id: 'profile' as const,
                          label: 'Profil & Rumah',
                          sub: data.resident?.houseCode || 'Data akun',
                          icon: User,
                          badge: 0,
                          onClick: () => navigateResidentTab('profile'),
                        },
                      ].map((item) => {
                        const ItemIcon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={item.onClick}
                            className={`rounded-2xl border p-3.5 text-left transition-colors min-h-[96px] flex flex-col justify-between gap-2.5 cursor-pointer ${
                              item.badge > 0
                                ? 'border-[#2E765D]/50 bg-white hover:border-[#173C35]'
                                : 'border-[#E2E8F0] bg-white hover:border-[#2E765D]/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 w-full">
                              <span className="w-9 h-9 rounded-xl bg-[#E8F1EE] text-[#173C35] flex items-center justify-center shrink-0">
                                <ItemIcon className="w-4 h-4" />
                              </span>
                              {item.badge > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#B45309] text-white text-[10px] font-bold tabular-nums">
                                  {item.badge}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#173C35] truncate">{item.label}</p>
                              <p className="text-[11px] text-[#64748B] truncate mt-0.5">{item.sub}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Latest Notices Preview */}
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-sm font-semibold text-[#1F2937]">Pengumuman Terkini</h2>
                      <button
                        type="button"
                        onClick={() => navigateResidentTab('notices')}
                        className="text-xs font-medium text-[#2E765D] hover:underline"
                      >
                        Semua
                      </button>
                    </div>
                    {data.announcements.length === 0 ? (
                      <p className="text-xs text-[#64748B]">Belum ada pengumuman dari pengurus RT.</p>
                    ) : (
                      <div className="divide-y divide-[#F1F5F9]">
                        {data.announcements.slice(0, 3).map((a) => (
                          <div key={a.id} className="py-3 first:pt-0 last:pb-0">
                            <p className="text-xs font-medium text-[#2E765D]">
                              {a.category} · {formatDateId(a.publishedAt)}
                            </p>
                            <p className="mt-0.5 text-sm font-semibold text-[#1F2937]">{a.title}</p>
                            <p className="mt-1 text-xs text-[#475569] line-clamp-2">{a.body}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Aggregate Public RT Finance */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="text-sm font-semibold text-[#1F2937]">Transparansi Kas Lingkungan</h2>
                        <p className="mt-0.5 text-xs text-[#64748B]">
                          Ringkasan saldo kas agregat RT tanpa data pribadi warga lain.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateResidentTab('reports')}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#173C35] hover:underline whitespace-nowrap shrink-0"
                      >
                        <FileBarChart2 className="w-3.5 h-3.5" />
                        <span>Laporan Lengkap</span>
                      </button>
                    </div>
                    <div className="mt-4 p-4 rounded-xl bg-[#F5F7F4]">
                      <p className="text-xs text-[#64748B]">Total Saldo Kas RT</p>
                      <div className="mt-1 text-2xl font-bold text-[#173C35]">
                        <MoneyDisplay amount={data.aggregateFinance.totalBalance} />
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-[#475569]">
                        <span>Masuk: <MoneyDisplay amount={data.aggregateFinance.totalIncome} /></span>
                        <span>Keluar: <MoneyDisplay amount={data.aggregateFinance.totalExpense} /></span>
                      </div>
                    </div>

                    <div className="mt-4 divide-y divide-[#F1F5F9]">
                      {data.aggregateFinance.cashAccounts.map((acc) => (
                        <div key={acc.id} className="py-2.5 flex items-center justify-between text-sm">
                          <span className="text-[#475569]">{acc.name}</span>
                          <MoneyDisplay amount={acc.currentBalance} className="font-semibold text-[#173C35]" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'siaga' && (
              <SiagaWorkspace
                subTab={siagaSubTab}
                onSubTabChange={(nextSub) => navigateResidentTab('siaga', nextSub)}
                role={userRole}
                tenantId={tenantId}
                sharedRealtime={globalSiaga.realtime}
              />
            )}

            {tab === 'bills' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h1 className="text-lg font-bold text-[#173C35]">Tagihan & Riwayat Pembayaran</h1>
                    <p className="text-xs text-[#64748B]">
                      {data.resident
                        ? `${data.resident.houseCode} · ${data.resident.addressDetail || tenantName}`
                        : 'Akun Anda belum tertaut ke nomor rumah tertentu.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {billsSubTab === 'invoices' && Boolean(data.resident) && payableInvoices.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => openPayModal(payableInvoices)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#2E765D] hover:bg-[#245f4b] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Bayar Semua ({payableInvoices.length})</span>
                      </button>
                    )}
                    <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1 self-start">
                      <button
                        type="button"
                        onClick={() => setBillsSubTab('invoices')}
                        className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                          billsSubTab === 'invoices'
                            ? 'bg-[#173C35] text-white'
                            : 'text-[#475569] hover:text-[#173C35]'
                        }`}
                      >
                        Tagihan ({data.invoices.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillsSubTab('history')}
                        className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                          billsSubTab === 'history'
                            ? 'bg-[#173C35] text-white'
                            : 'text-[#475569] hover:text-[#173C35]'
                        }`}
                      >
                        Riwayat ({data.payments.length})
                      </button>
                    </div>
                  </div>
                </div>

                {notice && (
                  <div className="rounded-xl border border-[#2E765D]/30 bg-[#ECFDF5] px-4 py-3 text-xs text-[#173C35]">
                    {notice}
                  </div>
                )}

                {billsSubTab === 'invoices' ? (
                  data.invoices.length === 0 ? (
                    <EmptyState
                      title="Belum ada tagihan"
                      description="Tagihan iuran rumah tangga Anda akan muncul di sini saat pengurus menerbitkan periode baru."
                    />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {data.invoices.map((inv) => {
                        const remaining = Math.max(0, Number(inv.amount) - Number(inv.paidAmount));
                        const hasPendingConfirmation = pendingInvoiceIds.has(inv.id);
                        const canSubmitPayment =
                          Boolean(data.resident) &&
                          remaining > 0 &&
                          inv.status !== 'paid' &&
                          inv.status !== 'cancelled' &&
                          !hasPendingConfirmation;
                        return (
                          <div
                            key={inv.id}
                            className="rounded-2xl border border-[#E2E8F0] bg-white p-4 hover:border-[#CBD5E1] transition-colors flex flex-col justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-sm font-semibold text-[#1F2937]">{inv.feeNameSnapshot}</p>
                                  <p className="text-xs text-[#64748B]">
                                    {inv.periodLabel} · Jatuh tempo {formatDateId(inv.dueDate)}
                                  </p>
                                </div>
                                <StatusLabel status={inv.status} />
                              </div>
                              <div className="mt-3 pt-3 border-t border-[#F1F5F9] flex items-center justify-between text-sm">
                                <span className="text-xs text-[#64748B]">
                                  Nominal: <MoneyDisplay amount={inv.amount} />
                                </span>
                                {remaining > 0 ? (
                                  <span className="text-xs font-semibold text-[#DC2626]">
                                    Sisa: <MoneyDisplay amount={remaining} />
                                  </span>
                                ) : (
                                  <span className="text-xs font-semibold text-[#2E765D] inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Lunas</span>
                                  </span>
                                )}
                              </div>
                            </div>
                            {hasPendingConfirmation ? (
                              <div className="w-full min-h-[38px] px-3 rounded-xl border border-[#D97706]/30 bg-amber-50 text-[#B45309] text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                                <Clock className="w-3.5 h-3.5" />
                                <span>Menunggu Verifikasi Bendahara</span>
                              </div>
                            ) : canSubmitPayment ? (
                              <button
                                type="button"
                                onClick={() => openPayModal([inv])}
                                className="w-full min-h-[38px] rounded-xl bg-[#173C35] hover:bg-[#1f5148] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>Konfirmasi Pembayaran</span>
                              </button>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : data.payments.length === 0 ? (
                  <EmptyState
                    title="Belum ada riwayat pembayaran"
                    description="Pembayaran yang dicatat petugas atau bendahara akan tampil di sini."
                  />
                ) : (
                  <div className="space-y-3">
                    {data.payments.map((p) => (
                      <div key={p.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold text-[#173C35]">
                            <MoneyDisplay amount={p.amount} />
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {CHANNEL_LABELS[p.channel] ?? p.channel}
                            {p.referenceNumber ? ` · ${p.referenceNumber}` : ''} · {formatDateTimeId(p.paidAt)}
                          </p>
                          {p.allocations && p.allocations.length > 0 && (
                            <p className="text-xs text-[#64748B]">
                              Untuk:{' '}
                              {p.allocations.map((a) => `${a.feeName} (${a.periodLabel})`).join(', ')}
                            </p>
                          )}
                          {p.proofLabel && (
                            <p className="text-xs text-[#475569]">Bukti: {p.proofLabel}</p>
                          )}
                          {p.proofDataUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewReceiptUrl(p.proofDataUrl ?? null)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2E765D] hover:underline"
                            >
                              <ImagePlus className="w-3.5 h-3.5" />
                              <span>Lihat Foto Bukti</span>
                            </button>
                          )}
                          {p.rejectionReason && (
                            <p className="text-xs text-[#DC2626]">Alasan ditolak: {p.rejectionReason}</p>
                          )}
                        </div>
                        <StatusLabel status={p.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'reports' && <ReportsView tenantName={tenantName} role={userRole} />}

            {tab === 'notices' && (
              <div className="space-y-4">
                <h1 className="text-lg font-bold text-[#173C35]">Pengumuman RT</h1>
                {data.announcements.length === 0 ? (
                  <EmptyState title="Belum ada pengumuman" description="Pengumuman pengurus akan tampil di sini." />
                ) : (
                  <div className="space-y-3">
                    {data.announcements.map((a) => (
                      <article key={a.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
                        <p className="text-xs font-medium text-[#2E765D]">
                          {a.category} · {formatDateTimeId(a.publishedAt)}
                        </p>
                        <h2 className="mt-1 text-base font-semibold text-[#1F2937]">{a.title}</h2>
                        <p className="mt-2 text-sm text-[#475569] leading-relaxed whitespace-pre-line">{a.body}</p>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'profile' && (
              <div className="space-y-6">
                <div className="w-full rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                    <div>
                      <h1 className="text-lg font-bold text-[#173C35]">Profil Akun Warga</h1>
                      <p className="text-xs text-[#64748B]">
                        Informasi keanggotaan lingkungan dan data kontak Anda yang terdaftar di RT.
                      </p>
                    </div>
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#F5F7F4] text-[#173C35] self-start">
                      {ROLE_LABELS[userRole] ?? userRole}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] p-4">
                    <div>
                      <p className="text-xs text-[#64748B]">Lingkungan RT</p>
                      <p className="font-semibold text-[#173C35] mt-0.5">{tenantName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Rumah Tertaut</p>
                      <p className="font-semibold text-[#173C35] mt-0.5">
                        {data.resident?.houseCode ?? 'Belum tertaut'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#64748B]">Email Akun</p>
                      <p className="font-medium text-[#1F2937] mt-0.5 truncate">{userEmail}</p>
                    </div>
                  </div>

                  {profileFeedback && (
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                        profileFeedback.kind === 'ok'
                          ? 'border-[#2E765D]/30 bg-[#ECFDF5] text-[#173C35]'
                          : 'border-[#DC2626]/30 bg-red-50 text-[#DC2626]'
                      }`}
                    >
                      {profileFeedback.text}
                    </div>
                  )}

                  <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block text-xs font-medium text-[#475569] mb-1">Nama Lengkap</label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#475569] mb-1">Nomor HP / WhatsApp</label>
                      <input
                        type="text"
                        value={profilePhone}
                        onChange={(e) => setProfilePhone(e.target.value)}
                        placeholder="0812xxxxxxxx"
                        className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F1F5F9]">
                      <button
                        type="button"
                        onClick={() => setConfirmLogoutOpen(true)}
                        className="min-h-[42px] px-4 inline-flex items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] text-xs font-medium text-[#DC2626] hover:bg-red-50 transition-colors"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Keluar dari Akun</span>
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="min-h-[42px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#173C35] hover:bg-[#1f5148] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                      >
                        <Save className="w-4 h-4" />
                        <span>{savingProfile ? 'Menyimpan...' : 'Simpan Perubahan Profil'}</span>
                      </button>
                    </div>
                  </form>
                </div>

                {data.householdMembers && data.householdMembers.length > 0 && (
                  <div className="w-full rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-3">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#2E765D]" />
                      <h2 className="text-sm font-bold text-[#173C35]">
                        Anggota Terdaftar di Rumah {data.resident?.houseCode}
                      </h2>
                    </div>
                    <div className="divide-y divide-[#F1F5F9]">
                      {data.householdMembers.map((m) => (
                        <div key={m.id} className="py-2.5 flex items-center justify-between text-sm">
                          <div>
                            <p className="font-medium text-[#1F2937]">{m.fullName}</p>
                            <p className="text-xs text-[#64748B]">
                              {m.relationship || 'Anggota Keluarga'}
                              {m.isPrimaryPayer ? ' · Penanggung Jawab Iuran' : ''}
                            </p>
                          </div>
                          <StatusLabel status={m.status} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (64px height, >=44px touch targets, 5 tabs) */}
      <nav
        aria-label="Navigasi warga"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] grid grid-cols-5 items-center"
      >
        {[
          { id: 'home', label: 'Beranda', icon: Home },
          { id: 'siaga', label: 'Siaga', icon: Radio },
          { id: 'bills', label: 'Tagihan', icon: Receipt },
          { id: 'reports', label: 'Laporan', icon: FileBarChart2 },
          { id: 'profile', label: 'Profil', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateResidentTab(item.id as ResidentTab)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 ${
                active ? 'text-[#173C35] font-semibold' : 'text-[#64748B]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Resident Payment Confirmation Modal */}
      <Modal
        open={payingInvoices.length > 0}
        title={
          payingInvoices.length > 1
            ? `Konfirmasi Bayar ${payingInvoices.length} Tagihan Sekaligus`
            : 'Konfirmasi Pembayaran Iuran'
        }
        subtitle={
          payingInvoices.length === 1
            ? `${payingInvoices[0].feeNameSnapshot} (${payingInvoices[0].periodLabel})`
            : payingInvoices.map((i) => `${i.feeNameSnapshot} (${i.periodLabel})`).join(' · ')
        }
        onClose={() => setPayingInvoices([])}
      >
        <form onSubmit={handleSubmitResidentPayment} className="space-y-4">
          {payError && (
            <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
              {payError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1.5">Metode Pembayaran</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'qris_manual' as const, label: 'QRIS' },
                { id: 'bank_transfer' as const, label: 'Transfer Bank' },
                { id: 'cash' as const, label: 'Titip Tunai' },
              ].map((method) => {
                const active = payChannel === method.id;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => setPayChannel(method.id)}
                    className={`min-h-[40px] px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#173C35] bg-[#173C35] text-white'
                        : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    {method.label}
                  </button>
                );
              })}
            </div>
          </div>

          {payChannel === 'qris_manual' && (
            data?.paymentSettings?.qrisImageUrl ? (
              <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/70 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#173C35]/10 text-[#173C35] flex items-center justify-center shrink-0">
                      <QrCode className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1E293B] truncate">
                        {data.paymentSettings.qrisLabel || 'QRIS Kas RT'}
                      </p>
                      <p className="text-[11px] text-[#475569]">
                        Scan lewat DANA, GoPay, OVO, ShopeePay, atau m-Banking
                      </p>
                    </div>
                  </div>
                  <a
                    href={data.paymentSettings.qrisImageUrl}
                    download="qris-iuran-rt.jpg"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#173C35] hover:bg-[#F8FAFC] shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Simpan QR
                  </a>
                </div>

                <div className="flex justify-center">
                  <img
                    src={data.paymentSettings.qrisImageUrl}
                    alt={data.paymentSettings.qrisLabel || 'Kode QRIS RT'}
                    className="max-h-64 w-auto rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-sm object-contain"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#64748B]">Nominal Bayar</p>
                    <p className="text-sm font-bold text-[#173C35] tabular-nums">
                      {formatRupiah(Number(payAmount) || 0)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyPayValue('amount', String(Math.round(Number(payAmount) || 0)))}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-semibold text-[#173C35] hover:bg-[#E2E8F0]/50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedPayField === 'amount' ? 'Tersalin!' : 'Salin Nominal'}
                  </button>
                </div>

                {data.paymentSettings.bankAccountInfo && (
                  <p className="text-[11px] text-[#475569]">
                    Alternatif rekening: <span className="font-medium text-[#1E293B]">{data.paymentSettings.bankAccountInfo}</span>
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
                <p className="font-semibold">Gambar QRIS belum diunggah pengurus RT.</p>
                <p>
                  Gunakan metode Transfer Bank / Titip Tunai, atau minta bendahara mengunggah QRIS di menu Pengaturan / Pembayaran.
                </p>
                {data?.paymentSettings?.bankAccountInfo && (
                  <p className="pt-1 text-[#1E293B] font-medium">
                    Info rekening RT: {data.paymentSettings.bankAccountInfo}
                  </p>
                )}
              </div>
            )
          )}

          {payChannel === 'bank_transfer' && data?.paymentSettings?.bankAccountInfo && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Rekening / E-Wallet Tujuan RT
                </p>
                <p className="mt-0.5 text-xs font-semibold text-[#1E293B] break-words">
                  {data.paymentSettings.bankAccountInfo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyPayValue('bank', data.paymentSettings?.bankAccountInfo || '')}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#173C35] hover:bg-[#F8FAFC] shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedPayField === 'bank' ? 'Tersalin!' : 'Salin'}
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Nominal Dibayar (Rp)</label>
            <input
              type="number"
              required
              min={1}
              step="1"
              disabled={payingInvoices.length > 1}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm tabular-nums disabled:bg-[#F8FAFC]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1.5">
              Unggah Bukti Pembayaran {payChannel === 'cash' ? '(Opsional)' : '(Foto / Screenshot)'}
            </label>
            {payProofImage ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4]/60 p-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setPreviewReceiptUrl(payProofImage)}
                    className="shrink-0 rounded-lg overflow-hidden border border-[#E2E8F0] bg-white"
                  >
                    <img
                      src={payProofImage}
                      alt="Pratinjau bukti pembayaran"
                      className="h-16 w-16 object-cover"
                    />
                  </button>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#173C35] truncate">Bukti pembayaran siap dikirim</p>
                    <p className="text-[11px] text-[#64748B]">Klik gambar untuk perbesar</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <label className="cursor-pointer rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#173C35] hover:bg-[#F8FAFC]">
                    Ganti
                    <input type="file" accept="image/*" onChange={handleReceiptFileChange} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPayProofImage(null)}
                    className="rounded-lg border border-[#FECACA] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#DC2626] hover:bg-red-50"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:bg-[#F1F5F9]/70 px-4 py-5 cursor-pointer transition-colors text-center">
                <div className="w-9 h-9 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center text-[#173C35]">
                  <ImagePlus className="w-4 h-4" />
                </div>
                <p className="text-xs font-semibold text-[#173C35]">Klik untuk unggah screenshot / foto struk</p>
                <p className="text-[11px] text-[#64748B]">
                  Bukti sukses DANA / QRIS / m-Banking (JPG, PNG, WebP)
                </p>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleReceiptFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Keterangan Bukti {payProofImage || payChannel === 'cash' ? '(Opsional)' : ''}
              </label>
              <input
                type="text"
                required={!payProofImage && payChannel !== 'cash'}
                value={payProof}
                onChange={(e) => setPayProof(e.target.value)}
                placeholder="Contoh: DANA QRIS a.n. Budi 12 Des"
                className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">Nomor Referensi (Opsional)</label>
              <input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Contoh: 20261212-DANA-8812"
                className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">Catatan Tambahan (Opsional)</label>
            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="Catatan untuk bendahara..."
              className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayingInvoices([])}
              className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submittingPay}
              className="min-h-[40px] px-4 rounded-lg bg-[#173C35] hover:bg-[#1f5148] disabled:opacity-50 text-white text-xs font-semibold"
            >
              {submittingPay ? 'Mengirim...' : 'Kirim Konfirmasi'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Receipt Image Lightbox Modal */}
      <Modal
        open={Boolean(previewReceiptUrl)}
        title="Foto Bukti Pembayaran"
        onClose={() => setPreviewReceiptUrl(null)}
      >
        {previewReceiptUrl && (
          <div className="flex justify-center">
            <img
              src={previewReceiptUrl}
              alt="Bukti transfer warga"
              className="max-h-[70vh] rounded-xl border border-[#E2E8F0] object-contain"
            />
          </div>
        )}
      </Modal>

      {/* Mobile Bottom Navigation Bar for Warga */}
      <nav
        aria-label="Navigasi bawah warga"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8F0] px-2 py-1.5"
      >
        <div className="grid grid-cols-5 gap-1">
          {[
            { id: 'home' as const, label: 'Beranda', icon: Home, badge: 0 },
            { id: 'bills' as const, label: 'Tagihan', icon: Receipt, badge: unpaidInvoices.length },
            { id: 'siaga' as const, label: 'Siaga', icon: Radio, badge: 0 },
            { id: 'reports' as const, label: 'Kas RT', icon: FileBarChart2, badge: 0 },
            { id: 'profile' as const, label: 'Profil', icon: User, badge: 0 },
          ].map((navItem) => {
            const NavIcon = navItem.icon;
            const active = tab === navItem.id;
            return (
              <button
                key={navItem.id}
                type="button"
                onClick={() => navigateResidentTab(navItem.id, navItem.id === 'siaga' ? 'overview' : undefined, false)}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] transition-colors ${
                  active ? 'text-[#173C35] font-bold bg-[#E8F1EE]' : 'text-[#64748B] font-medium'
                }`}
              >
                <NavIcon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full px-0.5">{navItem.label}</span>
                {navItem.badge > 0 && (
                  <span className="absolute top-1 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#B45309] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {navItem.badge > 9 ? '9+' : navItem.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <GlobalSiagaFloatingBar
        receivingFrom={globalSiaga.receivingFrom}
        activeSosBanner={globalSiaga.activeSosBanner}
        audioUnlocked={globalSiaga.audioUnlocked}
        audioMuted={globalSiaga.audioMuted}
        onUnlockAudio={globalSiaga.unlockAudio}
        onToggleMute={() => globalSiaga.setAudioMuted((m) => !m)}
        onDismissSos={globalSiaga.dismissSosBanner}
        onOpenSiagaSos={() => navigateResidentTab('siaga', 'sos', false)}
      />

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Keluar dari Akun?"
        description="Anda akan keluar dari portal warga dan perlu masuk kembali untuk mengakses data lingkungan."
        confirmLabel="Ya, Keluar"
        danger
        onConfirm={async () => {
          setConfirmLogoutOpen(false);
          await logOut();
        }}
        onCancel={() => setConfirmLogoutOpen(false)}
      />
    </div>
  );
};
