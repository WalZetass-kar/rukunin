import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileBarChart2,
  FileText,
  Home,
  ImagePlus,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  MessageSquareWarning,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Radio,
  Receipt,
  Save,
  ShieldCheck,
  Siren,
  SlidersHorizontal,
  User,
  UserCheck,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { apiJson, logOut } from '../lib/firebase.ts';
import { CHANNEL_LABELS, formatDateId, formatDateTimeId, formatRupiah, ROLE_LABELS } from '../lib/format.ts';
import { uploadImageAndGetUrl } from '../lib/image.ts';
import { RukuninLogo } from './RukuninLogo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { ReportsView } from './ReportsView.tsx';
import { LettersView } from './LettersView.tsx';
import { ResidentReportsView } from './ResidentReportsView.tsx';
import { GuestBookView } from './GuestBookView.tsx';
import { PollsView } from './PollsView.tsx';
import { InventoryView } from './InventoryView.tsx';
import { NotificationBell } from './NotificationBell.tsx';
import { QuickActionFab } from './QuickActionFab.tsx';
import { SiagaWorkspace } from './siaga/SiagaWorkspace.tsx';
import type { SiagaSubTab } from './siaga/types.ts';
import { getClientSosWindowStatus } from './siaga/types.ts';
import type { RondaScheduleResponse } from './siaga/RondaPanel.tsx';
import { useGlobalSiagaAudio } from '../hooks/useGlobalSiagaAudio.ts';
import { ResidentPortalSkeleton } from './Skeletons.tsx';
import {
  AnimatedMoneyDisplay,
  ConfirmDialog,
  EmptyState,
  FloatingToast,
  GreenBotanicalBackdrop,
  Modal,
  MoneyDisplay,
  StatusLabel,
} from './UIPrimitives.tsx';
import { SignaturePadCard } from './SignatureManager.tsx';

function getResidentGreetingId(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat Pagi';
  if (h < 15) return 'Selamat Siang';
  if (h < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}
import { HouseLocationPicker, type LatLngPoint } from './HouseLocationPicker.tsx';

interface ResidentPortalData {
  resident: {
    id: string;
    householdId: string;
    fullName: string;
    phone: string | null;
    relationship: string | null;
    houseCode: string;
    addressDetail: string | null;
    latitude?: string | null;
    longitude?: string | null;
    locationUpdatedAt?: string | null;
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
  feeTypes?: Array<{
    id: string;
    name: string;
    amount: string;
    frequency: string;
    dueDay: number | null;
  }>;
  allowPartialPayments?: boolean;
}

const RESIDENT_SIAGA_SUBMENU: Array<{
  id: SiagaSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Ringkasan Siaga', icon: ShieldCheck },
  { id: 'ronda', label: 'Jadwal Ronda', icon: CalendarClock },
  { id: 'chat', label: 'Chat & Status Warga', icon: MessageSquare },
  { id: 'map', label: 'Peta & Radar Siaga', icon: MapPin },
];

const RESIDENT_SIAGA_SUBTABS = new Set<SiagaSubTab>(['overview', 'ptt', 'sos', 'ronda', 'chat', 'map']);

type ResidentTab =
  | 'home'
  | 'siaga'
  | 'letters'
  | 'complaints'
  | 'guests'
  | 'polls'
  | 'inventory'
  | 'bills'
  | 'reports'
  | 'notices'
  | 'profile';

const RESIDENT_TAB_TO_SEGMENT: Record<ResidentTab, string> = {
  home: 'beranda',
  siaga: 'siaga',
  letters: 'surat',
  complaints: 'pengaduan',
  guests: 'buku-tamu',
  polls: 'musyawarah',
  inventory: 'inventaris',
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
  if (segment === 'surat') return { tab: 'letters', siagaSubTab: 'overview', isCanonical: true };
  if (segment === 'pengaduan') return { tab: 'complaints', siagaSubTab: 'overview', isCanonical: true };
  if (segment === 'buku-tamu') return { tab: 'guests', siagaSubTab: 'overview', isCanonical: true };
  if (segment === 'musyawarah') return { tab: 'polls', siagaSubTab: 'overview', isCanonical: true };
  if (segment === 'inventaris') return { tab: 'inventory', siagaSubTab: 'overview', isCanonical: true };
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
  tenantLogoUrl?: string | null;
  userId?: string;
  userEmail: string;
  userRole: string;
  isDemoReadOnly?: boolean;
  onExitPreview?: () => void;
}> = ({ tenantId, tenantName, tenantLogoUrl, userId = '', userEmail, userRole, isDemoReadOnly = false, onExitPreview }) => {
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
  const [rondaSummary, setRondaSummary] = useState<RondaScheduleResponse | null>(null);
  const [siagaChannelLocked, setSiagaChannelLocked] = useState<boolean>(true);
  const [sosWindow, setSosWindow] = useState(() => getClientSosWindowStatus());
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
  const [feeRatesModalOpen, setFeeRatesModalOpen] = useState(false);
  const [customPartialPay, setCustomPartialPay] = useState(false);

  // Resident profile edit state
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [houseLocationDraft, setHouseLocationDraft] = useState<LatLngPoint | null>(null);
  const [savingHouseLoc, setSavingHouseLoc] = useState(false);
  const [houseLocFeedback, setHouseLocFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadPortal = useCallback(() => {
    setLoading(true);
    apiJson<ResidentPortalData>('/api/v1/resident/portal')
      .then((res) => {
        setData(res);
        if (res.resident) {
          setProfileName(res.resident.fullName || '');
          setProfilePhone(res.resident.phone || '');
          const lat = res.resident.latitude ? Number(res.resident.latitude) : NaN;
          const lng = res.resident.longitude ? Number(res.resident.longitude) : NaN;
          setHouseLocationDraft(
            Number.isFinite(lat) && Number.isFinite(lng)
              ? { latitude: lat, longitude: lng }
              : null,
          );
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat portal warga.'))
      .finally(() => setLoading(false));

    apiJson<RondaScheduleResponse>('/api/v1/ronda/schedule')
      .then((res) => setRondaSummary(res))
      .catch(() => {});

    apiJson<{ groups?: Array<{ channels?: Array<{ pttAdminOnly?: boolean }> }> }>('/api/v1/siaga/bootstrap')
      .then((res) => {
        const ch = res.groups?.[0]?.channels?.[0];
        setSiagaChannelLocked(ch ? ch.pttAdminOnly !== false : true);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadPortal();
    const timer = window.setInterval(() => {
      setSosWindow(getClientSosWindowStatus());
    }, 30_000);
    return () => window.clearInterval(timer);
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
    setCustomPartialPay(false);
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

  const handleSaveHouseLocation = async () => {
    if (savingHouseLoc) return;
    setSavingHouseLoc(true);
    setHouseLocFeedback(null);
    try {
      await apiJson('/api/v1/resident/house-location', {
        method: 'PATCH',
        body: JSON.stringify({
          latitude: houseLocationDraft?.latitude ?? null,
          longitude: houseLocationDraft?.longitude ?? null,
        }),
      });
      setHouseLocFeedback({
        kind: 'ok',
        text: houseLocationDraft
          ? 'Titik lokasi rumah Anda berhasil disimpan agar mudah ditemukan pengurus RT.'
          : 'Pin lokasi rumah dihapus.',
      });
      loadPortal();
    } catch (err) {
      setHouseLocFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan titik lokasi rumah.',
      });
    } finally {
      setSavingHouseLoc(false);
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
      case 'letters':
        return 'Surat Pengantar RT';
      case 'complaints':
        return 'Lapor Warga';
      case 'guests':
        return 'Buku Tamu 1×24 Jam';
      case 'polls':
        return 'Musyawarah & Voting';
      case 'inventory':
        return 'Inventaris Aset RT';
      case 'profile':
        return 'Profil Akun';
      case 'siaga':
        return RESIDENT_SIAGA_SUBMENU.find((s) => s.id === siagaSubTab)?.label ?? 'RuangRT Siaga';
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
      { id: 'letters', label: 'Surat Pengantar', icon: FileText },
      { id: 'complaints', label: 'Lapor Warga', icon: MessageSquareWarning },
      { id: 'guests', label: 'Buku Tamu 1×24 Jam', icon: UserCheck },
      { id: 'polls', label: 'Musyawarah & Voting', icon: Vote },
      { id: 'inventory', label: 'Inventaris Aset RT', icon: Package },
      { id: 'notices', label: 'Pengumuman', icon: Megaphone },
      { id: 'profile', label: 'Profil Akun', icon: User },
    ];

    const renderResidentLink = (item: (typeof primaryItems)[number]) => {
      const Icon = item.icon;
      const active = tab === item.id;
      return (
        <button
          key={item.id}
          type="button"
          title={item.label}
          onClick={() => navigateResidentTab(item.id, undefined, isMobile)}
          className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors whitespace-nowrap ${
            active
              ? 'rukunin-nav-active font-semibold'
              : 'border-transparent text-white/75 hover:bg-white/[0.07] hover:text-white'
          }`}
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <Icon className="w-[17px] h-[17px] shrink-0 opacity-90" />
            <span className="truncate">{item.label}</span>
          </span>
          {typeof item.badge === 'number' && item.badge > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#B45309] text-white text-[10px] font-bold tabular-nums">
              {item.badge}
            </span>
          )}
        </button>
      );
    };

    const renderCategoryLabel = (label: string) => (
      <p className="sidebar-cat-label px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#5B7B71] select-none">
        {label}
      </p>
    );

    return (
      <nav className="flex-1 px-3 py-2 space-y-2.5 overflow-y-auto">
        {/* Kategori: Utama & Siaga (Prioritas Teratas) */}
        <div className="space-y-0.5">
          {renderCategoryLabel('Utama & Siaga')}
          {primaryItems.slice(0, 1).map(renderResidentLink)}

          {/* Direct Quick Links: Walkie-Talkie & SOS right at top */}
          <button
            type="button"
            title="Walkie-Talkie (PTT)"
            onClick={() => navigateResidentTab('siaga', 'ptt', isMobile)}
            className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold border transition-colors whitespace-nowrap ${
              tab === 'siaga' && siagaSubTab === 'ptt'
                ? 'rukunin-nav-active'
                : 'border-transparent text-white/80 hover:bg-white/[0.07] hover:text-white'
            }`}
          >
            <Radio className="w-[17px] h-[17px] shrink-0 text-[#2E765D]" />
            <span className="truncate">Walkie-Talkie (PTT)</span>
          </button>

          <button
            type="button"
            title="SOS Darurat"
            onClick={() => navigateResidentTab('siaga', 'sos', isMobile)}
            className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold border transition-colors whitespace-nowrap ${
              tab === 'siaga' && siagaSubTab === 'sos'
                ? 'rukunin-nav-active'
                : 'border-transparent text-white/80 hover:bg-white/[0.07] hover:text-white'
            }`}
          >
            <Siren className="w-[17px] h-[17px] shrink-0 text-[#DC2626]" />
            <span className="truncate">SOS Darurat</span>
          </button>

          <button
            type="button"
            title="RuangRT Siaga"
            aria-expanded={siagaMenuOpen}
            onClick={() => {
              const nextOpen = !siagaMenuOpen;
              setSiagaMenuOpen(nextOpen);
              if (nextOpen && tab !== 'siaga') {
                navigateResidentTab('siaga');
              }
            }}
            className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors whitespace-nowrap ${
              tab === 'siaga' && siagaSubTab !== 'ptt' && siagaSubTab !== 'sos'
                ? 'rukunin-nav-active font-semibold'
                : 'border-transparent text-white/75 hover:bg-white/[0.07] hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <ShieldCheck className="w-[17px] h-[17px] shrink-0 opacity-90" />
              <span>RuangRT Siaga</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 text-current opacity-60 transition-transform duration-200 ${
                siagaMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {siagaMenuOpen && (
            <div className="mt-1 ml-4 pl-3 border-l border-white/12 space-y-0.5">
              {RESIDENT_SIAGA_SUBMENU.map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = tab === 'siaga' && siagaSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    title={sub.label}
                    onClick={() => navigateResidentTab('siaga', sub.id, isMobile)}
                    className={`w-full ${isMobile ? 'min-h-[38px]' : ''} flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      isSubActive
                        ? 'rukunin-subnav-active'
                        : 'text-white/70 hover:bg-white/[0.07] hover:text-white'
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

        {/* Kategori: Layanan Warga */}
        <div className="space-y-0.5">
          {renderCategoryLabel('Layanan Warga')}
          {primaryItems.slice(3, 8).map(renderResidentLink)}
        </div>

        {/* Kategori: Keuangan & Iuran */}
        <div className="space-y-0.5">
          {renderCategoryLabel('Keuangan & Iuran')}
          {primaryItems.slice(1, 3).map(renderResidentLink)}
        </div>

        {/* Kategori: Informasi & Akun */}
        <div className="space-y-0.5">
          {renderCategoryLabel('Informasi & Akun')}
          {primaryItems.slice(8).map(renderResidentLink)}
        </div>
      </nav>
    );
  };

  const residentInitials = (data?.resident?.fullName || 'WG')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="min-h-screen bg-[#F5F7F4] text-[#1F2937] flex pb-16 lg:pb-0">
      {/* Desktop Sidebar (Soft Pastel Eucalyptus Shell) */}
      <aside
        className={`no-print hidden lg:flex lg:flex-col rukunin-sidebar-shell shrink-0 sticky top-0 h-screen overflow-x-hidden rukunin-sidebar-smooth ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[264px]'
        }`}
      >
        <div className={`h-16 flex items-center ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          {!sidebarCollapsed && <RukuninLogo variant="light" />}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="rukunin-sidebar-icon-btn p-2 rounded-xl border transition-colors"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {!sidebarCollapsed && (
          <div className="px-3 pb-2.5 space-y-2">
            <div className="rukunin-sidebar-card rounded-xl px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                {tenantLogoUrl ? (
                  <span className="w-8 h-8 rounded-lg bg-white border border-[#BFD9CC] p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                    <img src={tenantLogoUrl} alt={tenantName} className="w-full h-full object-contain" />
                  </span>
                ) : (
                  <span className="w-8 h-8 rounded-lg bg-[#D5E8DE] border border-[#BFD9CC] flex items-center justify-center shrink-0 text-[#2E6654]">
                    <Home className="w-4 h-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#23453C] truncate leading-snug">{tenantName}</p>
                  <p className="text-[11px] text-[#4C7A6B] truncate">
                    Portal Warga {data?.resident?.houseCode ? `· ${data.resident.houseCode}` : ''}
                  </p>
                </div>
              </div>
              {onExitPreview && (
                <button
                  type="button"
                  onClick={onExitPreview}
                  className="rukunin-sidebar-pill mt-2.5 w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali ke Mode Pengurus</span>
                </button>
              )}
            </div>
          </div>
        )}

        <div
          className={
            sidebarCollapsed
              ? 'flex-1 overflow-y-auto [&_p.sidebar-cat-label]:hidden [&_button_svg+span]:hidden [&_button>span:not(:has(svg))]:hidden [&_svg.lucide-chevron-down]:hidden [&_button]:justify-center [&_div.ml-4]:ml-0 [&_div.ml-4]:pl-0 [&_div.ml-4]:border-l-0'
              : 'flex-1 overflow-y-auto'
          }
        >
          {renderResidentSidebarNav(false)}
        </div>

        <div className="rukunin-sidebar-footer p-3">
          <div
            className={`rukunin-sidebar-card rounded-xl ${
              sidebarCollapsed
                ? 'p-1.5 flex flex-col items-center gap-1.5'
                : 'p-2 flex items-center justify-between gap-2'
            }`}
          >
            {!sidebarCollapsed && (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-[#4A8A73] border border-white/20 flex items-center justify-center text-[11px] font-bold text-white shrink-0 tracking-tight">
                  {residentInitials}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#23453C] truncate leading-tight">
                    {data?.resident?.fullName || 'Warga'}
                  </p>
                  <p className="text-[10px] text-[#5B7A70] truncate mt-0.5">{userEmail}</p>
                </div>
              </div>
            )}
            <div className={`flex items-center shrink-0 ${sidebarCollapsed ? 'flex-col gap-1.5' : 'gap-1'}`}>
              <ThemeToggle variant="sidebar" />
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                title="Keluar"
                aria-label="Keluar dari akun"
                className="rukunin-sidebar-icon-btn p-2 rounded-xl border transition-colors shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-[1050] flex">
          <div className="fixed inset-0 bg-black/35 rukunin-modal-backdrop" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[84vw] rukunin-sidebar-shell flex flex-col h-[100dvh] z-10 rukunin-drawer-left">
            <div className="h-14 px-4 flex items-center justify-between border-b border-[#CFE0D7] shrink-0">
              <RukuninLogo variant="light" />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="rukunin-sidebar-icon-btn min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-3 py-2.5 shrink-0">
              <div className="rukunin-sidebar-card rounded-xl px-3 py-2.5 space-y-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  {tenantLogoUrl && (
                    <span className="w-8 h-8 rounded-lg bg-white border border-[#BFD9CC] p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                      <img src={tenantLogoUrl} alt={tenantName} className="w-full h-full object-contain" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#23453C] truncate">{tenantName}</p>
                    <p className="text-[11px] text-[#4C7A6B]">
                      Portal Warga {data?.resident?.houseCode ? `· ${data.resident.houseCode}` : ''}
                    </p>
                  </div>
                </div>
                {onExitPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onExitPreview();
                    }}
                    className="rukunin-sidebar-pill w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Kembali ke Mode Pengurus</span>
                  </button>
                )}
              </div>
            </div>

            {renderResidentSidebarNav(true)}

            <div className="rukunin-sidebar-footer p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
              <div className="rukunin-sidebar-card rounded-xl p-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-[#4A8A73] flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                    {residentInitials}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#23453C] truncate">
                      {data?.resident?.fullName || 'Warga'}
                    </p>
                    <p className="text-[10px] text-[#5B7A70] truncate">{userEmail}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setConfirmLogoutOpen(true);
                  }}
                  aria-label="Keluar dari akun"
                  className="rukunin-sidebar-icon-btn min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-[#DCE5E0] shadow-[0_1px_2px_rgba(15,41,36,0.03)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi warga"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-[#173C35] hover:bg-[#F2F7F4]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#64748B] truncate max-w-[220px]">{tenantName}</span>
              <span className="hidden sm:inline text-[#CBD5E1]">/</span>
              <span className="font-bold tracking-tight text-[#173C35] truncate">{currentTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBell
              onNavigate={(p) => {
                const mapPath: Record<string, ResidentTab> = {
                  '/surat': 'letters',
                  '/pengaduan': 'complaints',
                  '/buku-tamu': 'guests',
                  '/musyawarah': 'polls',
                  '/inventaris': 'inventory',
                };
                const targetTab = mapPath[p];
                if (targetTab) navigateResidentTab(targetTab);
              }}
            />
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
          </div>
        </header>

        {isDemoReadOnly && (
          <div className="no-print border-b border-amber-300/70 bg-amber-50 px-4 sm:px-6 lg:px-8 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Mode Demo Warga (Hanya Baca / Read-Only):</strong> Data pratinjau tidak dapat ditambah, diubah, atau dihapus.
            </span>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-7xl w-full mx-auto space-y-6">
        {loading ? (
          <ResidentPortalSkeleton />
        ) : error || !data ? (
          <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 p-4 text-sm text-[#DC2626]">
            {error || 'Data portal warga tidak tersedia.'}
          </div>
        ) : (
          <div key={`${tab}:${tab === 'siaga' ? siagaSubTab : ''}`} className="rukunin-page-enter space-y-6">
            {tab === 'home' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 space-y-5">
                  {/* Clean Green Welcome Card (Zero buttons inside, botanical tree pattern) */}
                  <div className="rukunin-stagger-item rukunin-stagger-1 relative overflow-hidden rounded-2xl bg-[#173C35] bg-gradient-to-br from-[#173C35] via-[#1c4a41] to-[#235c51] text-white p-6 sm:p-7 border border-[#2E765D]/35">
                    <GreenBotanicalBackdrop variant="hero" />
                    <div className="relative z-10">
                      <div className="flex items-start gap-3.5">
                        {tenantLogoUrl && (
                          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/95 border border-white/40 p-1.5 flex items-center justify-center shrink-0 shadow-md overflow-hidden">
                            <img src={tenantLogoUrl} alt={tenantName} className="max-w-full max-h-full object-contain" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#A7F3D0]">
                            {tenantName} {data.resident ? `· ${data.resident.houseCode}` : ''}
                          </p>
                          <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-white">
                            {getResidentGreetingId()}, {data.resident ? data.resident.fullName : 'Warga'}
                          </h1>
                          <p className="mt-1 text-xs sm:text-sm text-white/85">
                            Selamat datang di lingkungan hijau {tenantName}. Semua informasi iuran, ronda, dan keamanan warga ada di sini.
                          </p>
                        </div>
                      </div>
                      <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <p className="text-xs text-white/75">Tagihan Rumah Tangga Belum Lunas</p>
                          <div className="mt-1 text-2xl sm:text-3xl font-bold text-white">
                            <AnimatedMoneyDisplay amount={totalUnpaid} />
                          </div>
                        </div>
                        <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#A7F3D0]">
                          {unpaidInvoices.length > 0 ? `${unpaidInvoices.length} Tagihan Aktif` : 'Semua Iuran Lunas'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons Placed Cleanly Below the Green Welcome Card */}
                  <div className="rukunin-stagger-item rukunin-stagger-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setBillsSubTab('invoices');
                        navigateResidentTab('bills');
                      }}
                      className="rukunin-btn-primary min-h-[46px] px-4 py-2.5 text-xs cursor-pointer"
                    >
                      <Receipt className="w-4 h-4" />
                      <span>
                        {unpaidInvoices.length > 0 ? `Lihat & Bayar ${unpaidInvoices.length} Tagihan` : 'Lihat Tagihan Iuran'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBillsSubTab('history');
                        navigateResidentTab('bills');
                      }}
                      className="rukunin-btn-outline min-h-[46px] px-4 py-2.5 text-xs cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4 text-[#2E765D]" />
                      <span>Riwayat Pembayaran</span>
                    </button>
                  </div>

                  {/* Menu Aksi Cepat Layanan Warga (tanpa duplikasi dengan tombol Tagihan, Siaga, & Ronda) */}
                  <div className="rukunin-stagger-item rukunin-stagger-2 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { label: 'Surat Pengantar', icon: FileText, onClick: () => navigateResidentTab('letters') },
                      { label: 'Lapor Warga', icon: MessageSquareWarning, onClick: () => navigateResidentTab('complaints') },
                      { label: 'Lapor Tamu', icon: UserCheck, onClick: () => navigateResidentTab('guests') },
                      { label: 'Voting RT', icon: Vote, onClick: () => navigateResidentTab('polls') },
                    ].map((qa) => {
                      const Icon = qa.icon;
                      return (
                        <button
                          key={qa.label}
                          type="button"
                          onClick={qa.onClick}
                          className="rukunin-card-interactive rukunin-card-action rounded-2xl border bg-white p-3 text-left flex items-center gap-2.5 cursor-pointer"
                        >
                          <span className="w-9 h-9 rounded-xl bg-[#D6F7E8] text-[#0E3B2E] flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-[#2E7D5B]" />
                          </span>
                          <span className="text-xs font-bold text-[#0E3B2E] leading-tight">
                            {qa.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Integrated RuangRT Siaga Card (Neutral surface so buttons stay below green welcome card) */}
                  <div className="rukunin-stagger-item rukunin-stagger-3 rukunin-card-interactive rukunin-card-info rukunin-motif-siaga rounded-2xl border bg-white p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#2E765D]">
                          Keamanan &amp; Tanggap Darurat
                        </p>
                        <h2 className="mt-0.5 text-base font-bold text-[#173C35]">
                          RuangRT Siaga
                        </h2>
                        <p className="mt-1 text-xs text-[#64748B]">
                          Komunikasi cepat warga, laporan darurat SOS, dan chat grup lingkungan.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateResidentTab('siaga', 'overview', false)}
                        className="shrink-0 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] hover:bg-[#E7F2EC] text-xs font-semibold text-[#173C35] transition-colors cursor-pointer"
                      >
                        Buka Panel
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => navigateResidentTab('siaga', 'ptt', false)}
                        className="group relative overflow-hidden min-h-[78px] rounded-2xl bg-gradient-to-br from-[#2E7D63] via-[#276B55] to-[#1F5644] hover:brightness-105 border border-[#5BA88E]/40 p-4 text-left flex items-center justify-between gap-3 transition-all shadow-sm cursor-pointer"
                      >
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 120 80"
                          className="pointer-events-none absolute right-0 bottom-0 h-20 w-28 opacity-20"
                        >
                          <circle cx="98" cy="40" r="18" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
                          <circle cx="98" cy="40" r="32" fill="none" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="4 4" />
                        </svg>
                        <span className="relative z-10 flex items-center gap-3 min-w-0">
                          <span className="w-11 h-11 rounded-xl border border-white/25 bg-white/15 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                            <Radio className="w-5 h-5 text-white" />
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#D1FAE5]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#6EE7B7]" />
                              {siagaChannelLocked ? 'Mode Dengar' : 'Kanal Aktif'}
                            </span>
                            <span className="block text-sm font-bold text-white leading-tight mt-0.5">Walkie-Talkie</span>
                            <span className="block text-[11px] text-white/85 truncate mt-0.5">
                              {siagaChannelLocked ? 'Dengar siaran Pengurus RT' : 'Bicara langsung ke kanal RT'}
                            </span>
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateResidentTab('siaga', sosWindow.isOpen ? 'sos' : 'chat', false)}
                        className={`group relative overflow-hidden min-h-[78px] rounded-2xl border p-4 text-left flex items-center justify-between gap-3 transition-all shadow-sm cursor-pointer ${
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
                        <span className="relative z-10 flex items-center gap-3 min-w-0">
                          <span className="w-11 h-11 rounded-xl border border-white/25 bg-white/15 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                            <Siren className="w-5 h-5 text-white" />
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-white/90">
                              <span className={`h-1.5 w-1.5 rounded-full ${sosWindow.isOpen ? 'bg-[#FECACA]' : 'bg-[#CBD5E1]'}`} />
                              {sosWindow.isOpen ? 'Aktif 24 Jam' : 'Di Luar Jam SOS'}
                            </span>
                            <span className="block text-sm font-bold text-white leading-tight mt-0.5">
                              {sosWindow.isOpen ? 'SOS Darurat' : 'Chat Siaga'}
                            </span>
                            <span className="block text-[11px] text-white/85 truncate mt-0.5">
                              {sosWindow.isOpen ? 'Kirim peringatan darurat RT' : 'Koordinasi cepat lewat chat'}
                            </span>
                          </span>
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Jadwal Piket Ronda Saya Card */}
                  <button
                    type="button"
                    onClick={() => navigateResidentTab('siaga', 'ronda')}
                    className="rukunin-stagger-item rukunin-stagger-4 rukunin-card-interactive rukunin-card-action rukunin-motif-community w-full text-left rounded-2xl border bg-white p-4 sm:p-5 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[#E8F1EE] text-[#173C35] flex items-center justify-center shrink-0">
                        <CalendarClock className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#173C35]">Jadwal Ronda Saya</span>
                          {rondaSummary?.mySchedules.some((s) => s.isToday) && (
                            <span className="rounded-full bg-[#2E765D] text-white px-2 py-0.5 text-[10px] font-bold">
                              Piket Malam Ini
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[#52605A] truncate">
                          {rondaSummary
                            ? rondaSummary.mySchedules.length > 0
                              ? `${rondaSummary.mySchedules.map((s) => `${s.dayLabel} (${s.startTime}–${s.endTime})`).join(' · ')} · ${rondaSummary.mySchedules[0].postLocation}`
                              : 'Belum terjadwal — ketuk untuk lihat jadwal lengkap 7 hari'
                            : 'Memuat jadwal piket lingkungan...'}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#2E765D] shrink-0">Lihat</span>
                  </button>

                  {/* Latest Notices Preview */}
                  <div className="rukunin-stagger-item rukunin-stagger-6 rukunin-card-info rukunin-motif-community rounded-2xl border bg-white p-5">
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
                <div className="lg:col-span-5 space-y-4 rukunin-stagger-item rukunin-stagger-3">
                  <div className="rukunin-card-interactive rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-5">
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
                        <AnimatedMoneyDisplay amount={data.aggregateFinance.totalBalance} />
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
                role="resident"
                tenantId={tenantId}
                sharedRealtime={globalSiaga.realtime}
                sharedAudioControl={globalSiaga.audioControl}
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
                    {(data.feeTypes?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => setFeeRatesModalOpen(true)}
                        className="min-h-[38px] px-3.5 rounded-xl border border-[#CFEBD9] bg-[#EBF9F2] hover:bg-[#D6F7E8] text-[#0E3B2E] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5 text-[#2E7D5B]" />
                        <span>Tarif Iuran RT</span>
                      </button>
                    )}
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

                {billsSubTab === 'invoices' && (data.feeTypes?.length ?? 0) > 0 && (
                  <div className="rounded-2xl border border-[#CFEBD9] bg-[#F3FBF7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#2E7D5B]">
                        Ketentuan Tarif Iuran Resmi {tenantName}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#173C35]">
                        {data.feeTypes!.map((ft) => (
                          <span key={ft.id} className="inline-flex items-center gap-1">
                            <span>{ft.name}:</span>
                            <strong className="tabular-nums">{formatRupiah(Number(ft.amount) || 0)}</strong>
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-left sm:text-right">
                        <p className="text-[10px] uppercase tracking-wider text-[#52605A]">Total Rutin / Bulan</p>
                        <p className="text-sm font-extrabold text-[#0E3B2E] tabular-nums">
                          {formatRupiah(
                            data.feeTypes!
                              .filter((ft) => ft.frequency === 'monthly')
                              .reduce((sum, ft) => sum + (Number(ft.amount) || 0), 0),
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFeeRatesModalOpen(true)}
                        className="min-h-[34px] px-3 rounded-lg border border-[#BFD9CC] bg-white hover:bg-[#EBF9F2] text-[11px] font-semibold text-[#0E3B2E] whitespace-nowrap cursor-pointer"
                      >
                        Rincian
                      </button>
                    </div>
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
                            className="rukunin-card-interactive rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-4 flex flex-col justify-between gap-3"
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
                      <div key={p.id} className="rukunin-card-interactive rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-4 flex items-start justify-between gap-3">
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

            {tab === 'reports' && <ReportsView tenantName={tenantName} role="resident" />}

            {tab === 'notices' && (
              <div className="space-y-4">
                <h1 className="text-lg font-bold text-[#173C35]">Pengumuman RT</h1>
                {data.announcements.length === 0 ? (
                  <EmptyState title="Belum ada pengumuman" description="Pengumuman pengurus akan tampil di sini." />
                ) : (
                  <div className="space-y-3">
                    {data.announcements.map((a) => (
                      <article key={a.id} className="rukunin-card-interactive rukunin-card-info rukunin-motif-community rounded-2xl border bg-white p-5">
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

                {data.resident && (
                  <div className="w-full rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                      <div>
                        <h2 className="text-base font-bold text-[#173C35]">Titik Lokasi Rumah Saya</h2>
                        <p className="text-xs text-[#64748B]">
                          Rumah <strong>{data.resident.houseCode}</strong> — Atur pin lokasi agar pengurus RT mudah menemukan rumah Anda saat kunjungan atau darurat.
                        </p>
                      </div>
                    </div>

                    {houseLocFeedback && (
                      <div
                        className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                          houseLocFeedback.kind === 'ok'
                            ? 'border-[#2E765D]/30 bg-[#ECFDF5] text-[#173C35]'
                            : 'border-[#DC2626]/30 bg-red-50 text-[#DC2626]'
                        }`}
                      >
                        {houseLocFeedback.text}
                      </div>
                    )}

                    <HouseLocationPicker
                      latitude={houseLocationDraft?.latitude ?? null}
                      longitude={houseLocationDraft?.longitude ?? null}
                      onChange={setHouseLocationDraft}
                      title={`Lokasi Rumah ${data.resident.houseCode}`}
                      helperText="Klik peta atau geser pin ke lokasi tepat rumah Anda, lalu tekan Simpan Lokasi Rumah."
                    />

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingHouseLoc}
                        onClick={handleSaveHouseLocation}
                        className="min-h-[42px] px-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#2E765D] hover:bg-[#245f4b] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                      >
                        <MapPin className="w-4 h-4" />
                        <span>{savingHouseLoc ? 'Menyimpan...' : 'Simpan Lokasi Rumah'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Digital Signature Pad for Resident */}
                <SignaturePadCard />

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
            {tab === 'letters' && (
              <LettersView
                role="resident"
                currentUserId={userId}
                defaultApplicantName={data.resident?.fullName}
                defaultHouseCode={data.resident?.houseCode ?? null}
              />
            )}

            {tab === 'complaints' && (
              <ResidentReportsView role="resident" currentUserId={userId} />
            )}

            {tab === 'guests' && (
              <GuestBookView
                role="resident"
                currentUserId={userId}
                defaultHouseCode={data.resident?.houseCode ?? null}
              />
            )}

            {tab === 'polls' && <PollsView role="resident" />}

            {tab === 'inventory' && (
              <InventoryView role="resident" defaultHouseCode={data.resident?.houseCode ?? null} />
            )}
          </div>
        )}
        </main>
      </div>

      <FloatingToast message={notice} tone="success" onClose={() => setNotice(null)} />

      {/* Floating Quick Action Button (Android-style speed dial above mobile bottom nav) */}
      <QuickActionFab
        mode="resident"
        bottomClassName="bottom-20 lg:bottom-6"
        onNavigate={(target) => {
          if (target === 'sos') navigateResidentTab('siaga', 'sos');
          else if (target === 'ptt') navigateResidentTab('siaga', 'ptt');
          else if (target === 'ronda') navigateResidentTab('siaga', 'ronda');
          else if (target === 'bills' || target === 'payments') {
            setBillsSubTab('invoices');
            navigateResidentTab('bills');
          } else if (target === 'house_map') navigateResidentTab('profile');
          else navigateResidentTab(target);
        }}
      />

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
              className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#173C35] font-bold' : 'text-[#64748B]'
              }`}
            >
              {active && (
                <span aria-hidden="true" className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full bg-[#2E765D]" />
              )}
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
            ? `Pembayaran ${payingInvoices.length} Tagihan Iuran RT`
            : `Bayar ${payingInvoices[0]?.feeNameSnapshot ?? 'Iuran RT'}`
        }
        subtitle={
          payingInvoices.length === 1
            ? `Periode ${payingInvoices[0].periodLabel} · Nominal resmi ditetapkan pengurus ${tenantName}`
            : `Total gabungan ${payingInvoices.length} tagihan resmi ${tenantName}`
        }
        onClose={() => setPayingInvoices([])}
      >
        <form onSubmit={handleSubmitResidentPayment} className="space-y-4">
          {payError && (
            <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
              {payError}
            </div>
          )}

          {/* Fixed Official RT Nominal Summary Banner (Always Visible for All Payment Methods) */}
          <div className="rounded-2xl border border-[#BFD9CC] bg-[#EBF9F2] p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#2E7D5B]">
                  Nominal Iuran Resmi Ditetapkan RT
                </p>
                <p className="mt-0.5 text-2xl font-extrabold text-[#0E3B2E] tabular-nums leading-tight">
                  {formatRupiah(Number(payAmount) || 0)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyPayValue('amount', String(Math.round(Number(payAmount) || 0)))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFD9CC] bg-white px-3 py-2 text-[11px] font-bold text-[#0E3B2E] hover:bg-[#D6F7E8] shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#2E7D5B]" />
                {copiedPayField === 'amount' ? 'Tersalin!' : 'Salin Nominal'}
              </button>
            </div>

            <div className="border-t border-[#CFEBD9] pt-2 space-y-1">
              {payingInvoices.map((inv) => {
                const rem = Math.max(0, Number(inv.amount) - Number(inv.paidAmount));
                return (
                  <div key={inv.id} className="flex items-center justify-between gap-2 text-xs text-[#173C35]">
                    <span className="truncate">
                      {inv.feeNameSnapshot} <span className="text-[#52605A]">({inv.periodLabel})</span>
                    </span>
                    <span className="font-bold tabular-nums shrink-0">{formatRupiah(rem)}</span>
                  </div>
                );
              })}
            </div>

            {data?.allowPartialPayments && payingInvoices.length === 1 && (
              <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#CFEBD9]">
                <span className="text-[11px] text-[#52605A]">
                  RT mengizinkan pembayaran sebagian (cicilan).
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !customPartialPay;
                    setCustomPartialPay(next);
                    if (!next && payingInvoices[0]) {
                      const fullRem = Math.max(0, Number(payingInvoices[0].amount) - Number(payingInvoices[0].paidAmount));
                      setPayAmount(String(fullRem));
                    }
                  }}
                  className="text-[11px] font-bold text-[#2E7D5B] hover:underline shrink-0 cursor-pointer"
                >
                  {customPartialPay ? 'Pakai Nominal Penuh' : 'Ubah Nominal Cicil'}
                </button>
              </div>
            )}
          </div>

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

          {customPartialPay && data?.allowPartialPayments && payingInvoices.length === 1 && (
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Nominal Cicilan / Sebagian (Rp)
              </label>
              <input
                type="number"
                required
                min={1}
                max={Math.max(1, Number(payingInvoices[0].amount) - Number(payingInvoices[0].paidAmount))}
                step="1"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm tabular-nums"
              />
            </div>
          )}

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

      {/* Modal Popup: Daftar Tarif Iuran Resmi RT */}
      <Modal
        open={feeRatesModalOpen}
        title={`Tarif Iuran Resmi ${tenantName}`}
        subtitle="Nominal iuran resmi yang telah ditetapkan oleh pengurus RT untuk setiap rumah."
        onClose={() => setFeeRatesModalOpen(false)}
      >
        <div className="space-y-4">
          {(data?.feeTypes?.length ?? 0) === 0 ? (
            <p className="text-xs text-[#64748B]">Pengurus RT belum menambahkan daftar tarif iuran rutin.</p>
          ) : (
            <>
              <div className="divide-y divide-[#E8EFEA] rounded-xl border border-[#DCE6E1] bg-white overflow-hidden">
                {data!.feeTypes!.map((ft) => (
                  <div key={ft.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0E3B2E] truncate">{ft.name}</p>
                      <p className="text-[11px] text-[#52605A]">
                        {ft.frequency === 'monthly'
                          ? `Rutin Bulanan${ft.dueDay ? ` · Jatuh tempo tgl ${ft.dueDay}` : ''}`
                          : ft.frequency === 'one_time'
                            ? 'Insidental / Sekali Bayar'
                            : ft.frequency}
                      </p>
                    </div>
                    <span className="text-sm font-extrabold text-[#173C35] tabular-nums shrink-0">
                      {formatRupiah(Number(ft.amount) || 0)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#BFD9CC] bg-[#EBF9F2] px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-[#0E3B2E]">Total Iuran Bulanan per Rumah</span>
                <span className="text-base font-extrabold text-[#0E3B2E] tabular-nums">
                  {formatRupiah(
                    data!.feeTypes!
                      .filter((ft) => ft.frequency === 'monthly')
                      .reduce((sum, ft) => sum + (Number(ft.amount) || 0), 0),
                  )}
                </span>
              </div>

              {data?.paymentSettings?.bankAccountInfo && (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#334155]">
                  <span className="font-semibold text-[#0E3B2E]">Rekening / E-Wallet Kas RT: </span>
                  {data.paymentSettings.bankAccountInfo}
                </div>
              )}
            </>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            {payableInvoices.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setFeeRatesModalOpen(false);
                  openPayModal(payableInvoices);
                }}
                className="rukunin-btn-primary min-h-[40px] px-4 text-xs"
              >
                Bayar Tagihan Aktif ({payableInvoices.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setFeeRatesModalOpen(false)}
              className="rukunin-btn-outline min-h-[40px] px-4 text-xs"
            >
              Tutup
            </button>
          </div>
        </div>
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
