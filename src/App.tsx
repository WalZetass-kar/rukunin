/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  BarChart3,
  BookOpen,
  Building2,
  CalendarClock,
  ChevronDown,
  CreditCard,
  Database,
  FileSpreadsheet,
  FileText,
  Home,
  KeyRound,
  LayoutDashboard,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  MessageSquareWarning,
  MinusCircle,
  Newspaper,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  Radio,
  Receipt,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Siren,
  SlidersHorizontal,
  Smartphone,
  UserCheck,
  Users,
  Vote,
  Wallet,
  X,
} from 'lucide-react';
import {
  apiJson,
  getActiveAuthToken,
  logOut,
  setActiveTenantHeader,
  subscribeAuthState,
  type AuthSessionUser,
} from './lib/firebase.ts';
import { ROLE_LABELS } from './lib/format.ts';
import { AuthLanding } from './components/AuthLanding.tsx';
import type { AdminSection } from './components/DashboardView.tsx';
import type { LedgerSubTab } from './components/LedgerExpensesView.tsx';
import type { SettingsSubTab } from './components/SettingsView.tsx';
import type { SiagaSubTab } from './components/siaga/types.ts';
import { useGlobalSiagaAudio } from './hooks/useGlobalSiagaAudio.ts';
import { RukuninLogo } from './components/RukuninLogo.tsx';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { AppBootSkeleton } from './components/Skeletons.tsx';
import { ConfirmDialog, OfflineIndicator } from './components/UIPrimitives.tsx';

const AuthPage = React.lazy(() => import('./components/AuthPage.tsx').then((m) => ({ default: m.AuthPage })));
const NewsDetailPage = React.lazy(() => import('./components/NewsDetailPage.tsx').then((m) => ({ default: m.NewsDetailPage })));
const NewsManagerView = React.lazy(() => import('./components/NewsManagerView.tsx').then((m) => ({ default: m.NewsManagerView })));
const OnboardingView = React.lazy(() => import('./components/OnboardingView.tsx').then((m) => ({ default: m.OnboardingView })));
const PlatformAdminView = React.lazy(() => import('./components/PlatformAdminView.tsx').then((m) => ({ default: m.PlatformAdminView })));
const DashboardView = React.lazy(() => import('./components/DashboardView.tsx').then((m) => ({ default: m.DashboardView })));
const HouseholdsView = React.lazy(() => import('./components/HouseholdsView.tsx').then((m) => ({ default: m.HouseholdsView })));
const HouseMapView = React.lazy(() => import('./components/HouseMapView.tsx').then((m) => ({ default: m.HouseMapView })));
const InvoicesView = React.lazy(() => import('./components/InvoicesView.tsx').then((m) => ({ default: m.InvoicesView })));
const PaymentsView = React.lazy(() => import('./components/PaymentsView.tsx').then((m) => ({ default: m.PaymentsView })));
const LedgerExpensesView = React.lazy(() => import('./components/LedgerExpensesView.tsx').then((m) => ({ default: m.LedgerExpensesView })));
const ReportsView = React.lazy(() => import('./components/ReportsView.tsx').then((m) => ({ default: m.ReportsView })));
const AnnouncementsView = React.lazy(() => import('./components/AnnouncementsView.tsx').then((m) => ({ default: m.AnnouncementsView })));
const LettersView = React.lazy(() => import('./components/LettersView.tsx').then((m) => ({ default: m.LettersView })));
const VerifyLetterPage = React.lazy(() => import('./components/VerifyLetterPage.tsx').then((m) => ({ default: m.VerifyLetterPage })));
const ResidentReportsView = React.lazy(() => import('./components/ResidentReportsView.tsx').then((m) => ({ default: m.ResidentReportsView })));
const GuestBookView = React.lazy(() => import('./components/GuestBookView.tsx').then((m) => ({ default: m.GuestBookView })));
const PollsView = React.lazy(() => import('./components/PollsView.tsx').then((m) => ({ default: m.PollsView })));
const InventoryView = React.lazy(() => import('./components/InventoryView.tsx').then((m) => ({ default: m.InventoryView })));
const NotificationBell = React.lazy(() => import('./components/NotificationBell.tsx').then((m) => ({ default: m.NotificationBell })));
const QuickActionFab = React.lazy(() => import('./components/QuickActionFab.tsx').then((m) => ({ default: m.QuickActionFab })));
const SettingsView = React.lazy(() => import('./components/SettingsView.tsx').then((m) => ({ default: m.SettingsView })));
const ResidentPortal = React.lazy(() => import('./components/ResidentPortal.tsx').then((m) => ({ default: m.ResidentPortal })));
const SiagaWorkspace = React.lazy(() => import('./components/siaga/SiagaWorkspace.tsx').then((m) => ({ default: m.SiagaWorkspace })));

interface MembershipRecord {
  membershipId: string;
  tenantId: string;
  role: string;
  status: string;
  tenantName: string;
  tenantCode: string;
  address: string | null;
  district: string | null;
  city: string | null;
  allowPartialPayments: boolean;
  expenseApprovalThreshold: string;
  logoUrl?: string | null;
}

interface MeResponse {
  user: {
    id: string;
    uid: string;
    email: string;
    fullName: string;
    phone: string | null;
    isPlatformAdmin?: boolean;
  };
  isDemoReadOnly?: boolean;
  memberships: MembershipRecord[];
  activeMembership: MembershipRecord | null;
  linkedResident: {
    id: string;
    householdId: string;
    houseCode: string;
  } | null;
  pendingJoinRequests: Array<{
    id: string;
    tenantName: string;
    requestedHouseCode: string | null;
    status: string;
    createdAt: string;
  }>;
  pendingTenants?: Array<{
    tenantId: string;
    tenantName: string;
    tenantCode: string;
    status: string;
    reviewNote: string | null;
  }>;
}

const CORE_SIDEBAR_ITEMS: Array<{
  id: 'dashboard' | 'households' | 'house_map';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'households', label: 'Warga & Rumah', icon: Users },
  { id: 'house_map', label: 'Peta Rumah Warga', icon: MapPin },
];

const FINANCE_DIRECT_ITEMS: Array<{
  id: 'invoices' | 'payments';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'invoices', label: 'Tagihan', icon: FileSpreadsheet },
  { id: 'payments', label: 'Pembayaran', icon: CreditCard },
];

const COMMUNICATION_SIDEBAR_ITEMS: Array<{
  id: 'announcements' | 'berita';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'announcements', label: 'Pengumuman', icon: Megaphone },
  { id: 'berita', label: 'Berita Warga', icon: Newspaper },
];

const CITIZEN_SERVICES_SIDEBAR_ITEMS: Array<{
  id: 'letters' | 'complaints' | 'guests' | 'polls' | 'inventory';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'letters', label: 'Surat Pengantar', icon: FileText },
  { id: 'complaints', label: 'Lapor Warga', icon: MessageSquareWarning },
  { id: 'guests', label: 'Buku Tamu 1×24 Jam', icon: UserCheck },
  { id: 'polls', label: 'Musyawarah & Voting', icon: Vote },
  { id: 'inventory', label: 'Inventaris Aset RT', icon: Package },
];

const LEDGER_SUBMENU_ITEMS: Array<{
  id: LedgerSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  managerOnly?: boolean;
}> = [
  { id: 'accounts', label: 'Akun Kas', icon: Wallet },
  { id: 'income', label: 'Pemasukan Lain', icon: ArrowDownLeft },
  { id: 'record_expense', label: 'Catat Pengeluaran', icon: MinusCircle, managerOnly: true },
  { id: 'expenses', label: 'Pengeluaran & Persetujuan', icon: FileText },
  { id: 'ledger', label: 'Buku Besar Mutasi', icon: BookOpen },
];

const SIAGA_SUBMENU_ITEMS: Array<{
  id: SiagaSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Ringkasan Siaga', icon: ShieldCheck },
  { id: 'ptt', label: 'Walkie-Talkie (PTT)', icon: Radio },
  { id: 'sos', label: 'SOS Darurat', icon: Siren },
  { id: 'ronda', label: 'Jadwal Ronda', icon: CalendarClock },
  { id: 'chat', label: 'Chat & Status Warga', icon: MessageSquare },
  { id: 'map', label: 'Peta & Lokasi', icon: MapPin },
  { id: 'governance', label: 'Grup, Perangkat & Bridge', icon: SlidersHorizontal },
];

const SETTINGS_SUBMENU_ITEMS: Array<{
  id: SettingsSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'general', label: 'Profil & Kebijakan RT', icon: Building2 },
  { id: 'fees', label: 'Jenis Iuran', icon: Receipt },
  { id: 'invitations', label: 'Undangan & Persetujuan', icon: KeyRound },
  { id: 'members', label: 'Pengurus & Anggota', icon: UserCheck },
  { id: 'audit', label: 'Log Audit', icon: ShieldAlert },
  { id: 'backup', label: 'Backup & Arsip RT', icon: Database },
];

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Terjadi kesalahan tampilan.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F7F4] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl border border-[#E2E8F0] bg-white p-6 text-center">
            <h1 className="text-lg font-bold text-[#173C35]">Terjadi Kendala Aplikasi</h1>
            <p className="mt-2 text-sm text-[#475569]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const VALID_LEDGER_TABS = new Set<LedgerSubTab>(['accounts', 'income', 'record_expense', 'expenses', 'ledger']);
const VALID_SIAGA_TABS = new Set<SiagaSubTab>(['overview', 'ptt', 'sos', 'ronda', 'chat', 'map', 'governance']);
const VALID_SETTINGS_TABS = new Set<SettingsSubTab>(['general', 'fees', 'invitations', 'members', 'audit', 'backup']);

const ADMIN_SECTION_TO_PATH: Record<Exclude<AdminSection, 'ledger' | 'siaga' | 'settings'>, string> = {
  dashboard: '/dashboard',
  households: '/warga',
  house_map: '/peta-rumah',
  letters: '/surat',
  complaints: '/pengaduan',
  guests: '/buku-tamu',
  polls: '/musyawarah',
  inventory: '/inventaris',
  invoices: '/tagihan',
  payments: '/pembayaran',
  reports: '/laporan',
  announcements: '/pengumuman',
  berita: '/berita',
};

function parseAdminRoute(pathname: string): {
  section: AdminSection;
  ledgerTab: LedgerSubTab;
  siagaTab: SiagaSubTab;
  settingsTab: SettingsSubTab;
  isCanonical: boolean;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const parts = clean.split('/').filter(Boolean);
  const head = parts[0] ?? '';
  const sub = parts[1] ?? '';

  if (head === 'dashboard' && parts.length === 1) {
    return { section: 'dashboard', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'warga' && parts.length === 1) {
    return { section: 'households', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'peta-rumah' && parts.length === 1) {
    return { section: 'house_map', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'surat' && parts.length === 1) {
    return { section: 'letters', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'pengaduan' && parts.length === 1) {
    return { section: 'complaints', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'buku-tamu' && parts.length === 1) {
    return { section: 'guests', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'musyawarah' && parts.length === 1) {
    return { section: 'polls', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'inventaris' && parts.length === 1) {
    return { section: 'inventory', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'tagihan' && parts.length === 1) {
    return { section: 'invoices', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'pembayaran' && parts.length === 1) {
    return { section: 'payments', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'laporan' && parts.length === 1) {
    return { section: 'reports', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'pengumuman' && parts.length === 1) {
    return { section: 'announcements', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'berita' && parts.length === 1) {
    return { section: 'berita', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: true };
  }
  if (head === 'kas') {
    const valid = sub && VALID_LEDGER_TABS.has(sub as LedgerSubTab) ? (sub as LedgerSubTab) : 'accounts';
    return { section: 'ledger', ledgerTab: valid, siagaTab: 'overview', settingsTab: 'general', isCanonical: sub === valid };
  }
  if (head === 'siaga') {
    const valid = sub && VALID_SIAGA_TABS.has(sub as SiagaSubTab) ? (sub as SiagaSubTab) : 'overview';
    return { section: 'siaga', ledgerTab: 'accounts', siagaTab: valid, settingsTab: 'general', isCanonical: sub === valid };
  }
  if (head === 'pengaturan') {
    const valid = sub && VALID_SETTINGS_TABS.has(sub as SettingsSubTab) ? (sub as SettingsSubTab) : 'general';
    return { section: 'settings', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: valid, isCanonical: sub === valid };
  }
  return { section: 'dashboard', ledgerTab: 'accounts', siagaTab: 'overview', settingsTab: 'general', isCanonical: false };
}

function buildAdminPath(
  section: AdminSection,
  opts?: { ledgerTab?: LedgerSubTab; siagaTab?: SiagaSubTab; settingsTab?: SettingsSubTab },
): string {
  if (section === 'ledger') return `/kas/${opts?.ledgerTab ?? 'accounts'}`;
  if (section === 'siaga') return `/siaga/${opts?.siagaTab ?? 'overview'}`;
  if (section === 'settings') return `/pengaturan/${opts?.settingsTab ?? 'general'}`;
  return ADMIN_SECTION_TO_PATH[section];
}

const NewsDetailRoute: React.FC<{
  onNavigateHome: () => void;
  onNavigateLogin: () => void;
}> = ({ onNavigateHome, onNavigateLogin }) => {
  const { slug = '' } = useParams<{ slug: string }>();
  return (
    <NewsDetailPage
      slug={slug}
      onNavigateHome={onNavigateHome}
      onNavigateLogin={onNavigateLogin}
    />
  );
};

const VerifyLetterRoute: React.FC<{ onBackHome: () => void }> = ({ onBackHome }) => {
  const { code = '' } = useParams<{ code: string }>();
  return <VerifyLetterPage code={code} onBackHome={onBackHome} />;
};

const PublicRouter: React.FC<{ initialInviteCode: string | null }> = ({ initialInviteCode }) => {
  const navigate = useNavigate();

  const navigateTo = useCallback(
    (nextPath: string) => {
      navigate(nextPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate],
  );

  return (
    <React.Suspense fallback={<AppBootSkeleton label="Memuat halaman..." />}>
    <Routes>
      <Route
        path="/"
        element={
          <AuthLanding
            initialInviteCode={initialInviteCode}
            onOpenAuthPage={(mode) => navigateTo(mode === 'register' ? '/daftar' : '/masuk')}
            onOpenNews={(slug) => navigateTo(`/berita/${slug}`)}
          />
        }
      />
      <Route
        path="/masuk"
        element={
          <AuthPage
            initialMode="login"
            initialInviteCode={initialInviteCode}
            onNavigateHome={() => navigateTo('/')}
          />
        }
      />
      <Route
        path="/daftar"
        element={
          <AuthPage
            initialMode="register"
            initialInviteCode={initialInviteCode}
            onNavigateHome={() => navigateTo('/')}
          />
        }
      />
      <Route
        path="/berita/:slug"
        element={
          <NewsDetailRoute
            onNavigateHome={() => navigateTo('/')}
            onNavigateLogin={() => navigateTo('/masuk')}
          />
        }
      />
      <Route
        path="/verifikasi-surat/:code"
        element={<VerifyLetterRoute onBackHome={() => navigateTo('/')} />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </React.Suspense>
  );
};

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [me, setMe] = useState<MeResponse | null>(null);
  const [meLoading, setMeLoading] = useState(false);
  const [meError, setMeError] = useState<string | null>(null);

  const parsedAdminRoute = useMemo(() => parseAdminRoute(location.pathname), [location.pathname]);
  const section = parsedAdminRoute.section;
  const ledgerTab = parsedAdminRoute.ledgerTab;
  const siagaTab = parsedAdminRoute.siagaTab;
  const settingsTab = parsedAdminRoute.settingsTab;

  const [ledgerMenuOpen, setLedgerMenuOpen] = useState(() => section === 'ledger');
  const [siagaMenuOpen, setSiagaMenuOpen] = useState(() => section === 'siaga');
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(() => section === 'settings');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  const cleanPath = location.pathname.replace(/\/+$/, '') || '/';
  const verifyLetterMatch = /^\/verifikasi-surat\/([^/]+)$/.exec(cleanPath);
  const isSuperAdminRoute = cleanPath === '/superadmin' || location.hash === '#superadmin';
  const isOnboardingRoute = cleanPath === '/onboarding';
  const isResidentPortalRoute = cleanPath === '/warga-portal' || cleanPath.startsWith('/warga-portal/');

  useEffect(() => {
    if (section === 'ledger') setLedgerMenuOpen(true);
    if (section === 'siaga') setSiagaMenuOpen(true);
    if (section === 'settings') setSettingsMenuOpen(true);
  }, [section]);

  const shouldRunAdminGlobalSiaga =
    Boolean(me?.activeMembership?.tenantId) &&
    me?.activeMembership?.role !== 'resident' &&
    !isResidentPortalRoute &&
    !isSuperAdminRoute &&
    !isOnboardingRoute;
  const globalSiaga = useGlobalSiagaAudio(
    shouldRunAdminGlobalSiaga ? (me?.activeMembership?.tenantId ?? '') : '',
  );

  const initialInviteCode =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('invite')
      : null;

  useEffect(() => {
    const unsub = subscribeAuthState((user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setMe(null);
        setActiveTenantHeader(null);
      }
    });
    return () => unsub();
  }, []);

  const loadMe = useCallback(async (preferredTenantId?: string) => {
    const token = await getActiveAuthToken();
    if (!token) return;
    if (preferredTenantId) {
      setActiveTenantHeader(preferredTenantId);
    }
    setMeLoading(true);
    setMeError(null);
    try {
      const data = await apiJson<MeResponse>('/api/v1/auth/me');
      setMe(data);
      if (data.activeMembership) {
        setActiveTenantHeader(data.activeMembership.tenantId);
      } else if (data.user.isPlatformAdmin && cleanPath !== '/onboarding') {
        navigate('/superadmin', { replace: true });
      }
    } catch (err) {
      setMeError(err instanceof Error ? err.message : 'Gagal memuat profil pengguna.');
    } finally {
      setMeLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && authUser?.uid) {
      loadMe();
    }
  }, [authReady, authUser?.uid, loadMe]);

  const handleSwitchTenant = async (tenantId: string) => {
    navigate('/dashboard');
    await loadMe(tenantId);
  };

  const handleNavigateSection = (next: AdminSection, subTab?: SiagaSubTab) => {
    if (next === 'settings') {
      setSettingsMenuOpen(true);
      navigate(buildAdminPath('settings', { settingsTab }));
      return;
    }
    if (next === 'ledger') {
      setLedgerMenuOpen(true);
      navigate(buildAdminPath('ledger', { ledgerTab: 'expenses' }));
      return;
    }
    if (next === 'siaga') {
      setSiagaMenuOpen(true);
      navigate(buildAdminPath('siaga', { siagaTab: subTab ?? siagaTab }));
      return;
    }
    navigate(buildAdminPath(next));
  };

  const handleSelectLedgerSubTab = (sub: LedgerSubTab) => {
    setLedgerMenuOpen(true);
    setMobileMenuOpen(false);
    navigate(buildAdminPath('ledger', { ledgerTab: sub }));
  };

  const handleSelectSiagaSubTab = (sub: SiagaSubTab) => {
    setSiagaMenuOpen(true);
    setMobileMenuOpen(false);
    navigate(buildAdminPath('siaga', { siagaTab: sub }));
  };

  const handleSelectSettingsSubTab = (sub: SettingsSubTab) => {
    setSettingsMenuOpen(true);
    setMobileMenuOpen(false);
    navigate(buildAdminPath('settings', { settingsTab: sub }));
  };

  useEffect(() => {
    if (!authReady || !authUser || !me) return;
    if (me.user.isPlatformAdmin && location.hash === '#superadmin') {
      navigate('/superadmin', { replace: true });
      return;
    }
    if (isSuperAdminRoute || isOnboardingRoute) return;
    if (!me.activeMembership) return;
    if (me.activeMembership.role === 'resident') {
      if (!isResidentPortalRoute) {
        navigate('/warga-portal/beranda', { replace: true });
      }
      return;
    }
    if (isResidentPortalRoute) return;
    if (!parsedAdminRoute.isCanonical) {
      navigate(buildAdminPath(parsedAdminRoute.section, {
        ledgerTab: parsedAdminRoute.ledgerTab,
        siagaTab: parsedAdminRoute.siagaTab,
        settingsTab: parsedAdminRoute.settingsTab,
      }), { replace: true });
    }
  }, [
    authReady,
    authUser,
    me,
    location.hash,
    isSuperAdminRoute,
    isOnboardingRoute,
    isResidentPortalRoute,
    parsedAdminRoute,
    navigate,
  ]);

  if (verifyLetterMatch) {
    return (
      <AppErrorBoundary>
        <React.Suspense fallback={<AppBootSkeleton label="Memuat verifikasi surat..." />}>
          <VerifyLetterPage
            code={decodeURIComponent(verifyLetterMatch[1])}
            onBackHome={() => navigate(authUser ? '/dashboard' : '/')}
          />
        </React.Suspense>
      </AppErrorBoundary>
    );
  }

  if (!authReady) {
    return <AppBootSkeleton label="Memeriksa sesi autentikasi..." />;
  }

  if (!authUser) {
    return (
      <AppErrorBoundary>
        <PublicRouter initialInviteCode={initialInviteCode} />
        <OfflineIndicator />
      </AppErrorBoundary>
    );
  }

  if (meLoading && !me) {
    return <AppBootSkeleton label="Memuat ruang kerja RT/RW Anda..." />;
  }

  if (meError && !me) {
    return (
      <div className="min-h-screen bg-[#F5F7F4] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-[#E2E8F0] bg-white p-6 text-center">
          <h1 className="text-base font-bold text-[#173C35]">Koneksi Server Belum Siap</h1>
          <p className="mt-2 text-sm text-[#DC2626]">{meError}</p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => loadMe()}
              className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-sm font-medium"
            >
              Coba Lagi
            </button>
            <button
              type="button"
              onClick={() => logOut()}
              className="px-4 py-2 rounded-lg border border-[#E2E8F0] text-sm font-medium text-[#475569]"
            >
              Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (me?.user?.isPlatformAdmin && isSuperAdminRoute) {
    return (
      <AppErrorBoundary>
        <React.Suspense fallback={<AppBootSkeleton label="Memuat Panel Super Admin..." />}>
          <PlatformAdminView
            currentUserId={me.user.id}
            userName={me.user.fullName}
            userEmail={me.user.email}
            hasActiveMembership={Boolean(me.activeMembership)}
            onBack={
              me.activeMembership
                ? () => {
                    navigate('/dashboard');
                    void loadMe();
                  }
                : undefined
            }
            onOpenOnboarding={() => navigate('/onboarding')}
          />
        </React.Suspense>
        <OfflineIndicator />
      </AppErrorBoundary>
    );
  }

  if (!me || !me.activeMembership || isOnboardingRoute) {
    return (
      <AppErrorBoundary>
        <React.Suspense fallback={<AppBootSkeleton label="Memuat persiapan lingkungan..." />}>
          <OnboardingView
            user={me?.user ?? { fullName: authUser.displayName || 'Pengguna', email: authUser.email || '' }}
            pendingRequests={me?.pendingJoinRequests ?? []}
            pendingTenants={me?.pendingTenants ?? []}
            initialInviteCode={initialInviteCode}
            onWorkspaceReady={async (tenantId) => {
              await loadMe(tenantId);
              navigate('/dashboard', { replace: true });
            }}
            onRefreshStatus={() => loadMe()}
            onOpenSuperAdmin={me?.user?.isPlatformAdmin ? () => navigate('/superadmin') : undefined}
            onCancel={me?.activeMembership ? () => navigate('/dashboard') : undefined}
          />
        </React.Suspense>
        <OfflineIndicator />
      </AppErrorBoundary>
    );
  }

  const active = me.activeMembership;
  const isResidentOnly = active.role === 'resident';

  if (isResidentOnly || (isResidentPortalRoute && Boolean(me.linkedResident))) {
    return (
      <AppErrorBoundary>
        <React.Suspense fallback={<AppBootSkeleton label="Memuat Portal Warga..." />}>
          <ResidentPortal
            tenantId={active.tenantId}
            tenantName={active.tenantName}
            tenantLogoUrl={active.logoUrl}
            userId={me.user.id}
            userEmail={me.user.email}
            userRole={active.role}
            isDemoReadOnly={Boolean(me.isDemoReadOnly)}
            onExitPreview={!isResidentOnly ? () => navigate('/dashboard') : undefined}
          />
        </React.Suspense>
        <OfflineIndicator />
      </AppErrorBoundary>
    );
  }

  const canManageLedger = active.role === 'rt_chair' || active.role === 'treasurer';
  const visibleLedgerSubItems = LEDGER_SUBMENU_ITEMS.filter(
    (item) => !item.managerOnly || canManageLedger,
  );

  const currentNavLabel =
    section === 'settings'
      ? `Pengaturan / ${SETTINGS_SUBMENU_ITEMS.find((s) => s.id === settingsTab)?.label ?? 'Umum'}`
      : section === 'ledger'
        ? `Kas & Transaksi / ${LEDGER_SUBMENU_ITEMS.find((l) => l.id === ledgerTab)?.label ?? 'Akun Kas'}`
        : section === 'siaga'
          ? `RuangRT Siaga / ${SIAGA_SUBMENU_ITEMS.find((s) => s.id === siagaTab)?.label ?? 'Ringkasan'}`
          : section === 'reports'
            ? 'Laporan'
            : [
                ...CORE_SIDEBAR_ITEMS,
                ...CITIZEN_SERVICES_SIDEBAR_ITEMS,
                ...FINANCE_DIRECT_ITEMS,
                ...COMMUNICATION_SIDEBAR_ITEMS,
              ].find((i) => i.id === section)?.label ?? 'Dashboard';

  const renderSectionLink = (
    item: {
      id: Exclude<AdminSection, 'ledger' | 'siaga' | 'settings'>;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    },
    isMobile: boolean,
  ) => {
    const Icon = item.icon;
    const isActive = section === item.id;
    return (
      <button
        key={item.id}
        type="button"
        title={item.label}
        onClick={() => {
          handleNavigateSection(item.id);
          if (isMobile) setMobileMenuOpen(false);
        }}
        className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors whitespace-nowrap ${
          isActive
            ? 'rukunin-nav-active font-semibold'
            : 'border-transparent text-white/75 hover:bg-white/[0.07] hover:text-white'
        }`}
      >
        <Icon className="w-[17px] h-[17px] shrink-0 opacity-90" />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  const renderCategoryLabel = (label: string) => (
    <p className="sidebar-cat-label px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#5B7B71] select-none">
      {label}
    </p>
  );

  const renderSidebarNav = (isMobile: boolean) => (
    <nav aria-label="Menu utama pengurus" className="flex-1 px-3 py-2 space-y-2.5 overflow-y-auto">
      {/* Kategori: Utama & Darurat (Prioritas Teratas) */}
      <div className="space-y-0.5">
        {renderCategoryLabel('Utama & Siaga')}
        {renderSectionLink(CORE_SIDEBAR_ITEMS[0], isMobile)}

        {/* Direct Quick Links for Walkie-Talkie & SOS at Top of Sidebar */}
        <button
          type="button"
          title="Walkie-Talkie (PTT)"
          onClick={() => handleSelectSiagaSubTab('ptt')}
          className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold border transition-colors whitespace-nowrap ${
            section === 'siaga' && siagaTab === 'ptt'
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
          onClick={() => handleSelectSiagaSubTab('sos')}
          className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-semibold border transition-colors whitespace-nowrap ${
            section === 'siaga' && siagaTab === 'sos'
              ? 'rukunin-nav-active'
              : 'border-transparent text-white/80 hover:bg-white/[0.07] hover:text-white'
          }`}
        >
          <Siren className="w-[17px] h-[17px] shrink-0 text-[#DC2626]" />
          <span className="truncate">SOS Darurat</span>
        </button>

        {/* Collapsible RuangRT Siaga Submenu right at top */}
        <div>
          <button
            type="button"
            title="RuangRT Siaga"
            aria-expanded={siagaMenuOpen}
            onClick={() => {
              const nextOpen = !siagaMenuOpen;
              setSiagaMenuOpen(nextOpen);
              if (nextOpen && section !== 'siaga') {
                navigate(buildAdminPath('siaga', { siagaTab }));
              }
            }}
            className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors whitespace-nowrap ${
              section === 'siaga' && siagaTab !== 'ptt' && siagaTab !== 'sos'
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
              {SIAGA_SUBMENU_ITEMS.filter((s) => s.id !== 'ptt' && s.id !== 'sos').map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = section === 'siaga' && siagaTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    title={sub.label}
                    onClick={() => handleSelectSiagaSubTab(sub.id)}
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
      </div>

      {/* Kategori: Kependudukan */}
      <div className="space-y-0.5">
        {renderCategoryLabel('Kependudukan')}
        {CORE_SIDEBAR_ITEMS.slice(1).map((item) => renderSectionLink(item, isMobile))}
      </div>

      {/* Kategori: Layanan Warga */}
      <div className="space-y-0.5">
        {renderCategoryLabel('Layanan Warga')}
        {CITIZEN_SERVICES_SIDEBAR_ITEMS.map((item) => renderSectionLink(item, isMobile))}
      </div>

      {/* Kategori: Keuangan & Iuran */}
      <div className="space-y-0.5">
        {renderCategoryLabel('Keuangan & Iuran')}
        {FINANCE_DIRECT_ITEMS.map((item) => renderSectionLink(item, isMobile))}

        {/* Collapsible Dropdown Submenu for Kas & Transaksi */}
        <div>
          <button
            type="button"
            title="Kas & Transaksi"
            aria-expanded={ledgerMenuOpen}
            onClick={() => {
              const nextOpen = !ledgerMenuOpen;
              setLedgerMenuOpen(nextOpen);
              if (nextOpen && section !== 'ledger') {
                navigate(buildAdminPath('ledger', { ledgerTab }));
              }
            }}
            className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors whitespace-nowrap ${
              section === 'ledger'
                ? 'rukunin-nav-active font-semibold'
                : 'border-transparent text-white/75 hover:bg-white/[0.07] hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Wallet className="w-[17px] h-[17px] shrink-0 opacity-90" />
              <span>Kas & Transaksi</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 text-current opacity-60 transition-transform duration-200 ${
                ledgerMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {ledgerMenuOpen && (
            <div className="mt-1 ml-4 pl-3 border-l border-white/12 space-y-0.5">
              {visibleLedgerSubItems.map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = section === 'ledger' && ledgerTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    title={sub.label}
                    onClick={() => handleSelectLedgerSubTab(sub.id)}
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

        {renderSectionLink({ id: 'reports', label: 'Laporan', icon: BarChart3 }, isMobile)}
      </div>

      {/* Kategori: Informasi & Komunikasi */}
      <div className="space-y-0.5">
        {renderCategoryLabel('Informasi & Komunikasi')}
        {COMMUNICATION_SIDEBAR_ITEMS.map((item) => renderSectionLink(item, isMobile))}
      </div>

      {/* Kategori: Administrasi Sistem */}
      <div className="space-y-0.5">
        {renderCategoryLabel('Administrasi Sistem')}
        <button
          type="button"
          title="Pengaturan"
          aria-expanded={settingsMenuOpen}
          onClick={() => {
            const nextOpen = !settingsMenuOpen;
            setSettingsMenuOpen(nextOpen);
            if (nextOpen && section !== 'settings') {
              navigate(buildAdminPath('settings', { settingsTab }));
            }
          }}
          className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors whitespace-nowrap ${
            section === 'settings'
              ? 'rukunin-nav-active font-semibold'
              : 'border-transparent text-white/75 hover:bg-white/[0.07] hover:text-white'
          }`}
        >
          <span className="inline-flex items-center gap-2.5">
            <Settings className="w-[17px] h-[17px] shrink-0 opacity-90" />
            <span>Pengaturan</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 text-current opacity-60 transition-transform duration-200 ${
              settingsMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {settingsMenuOpen && (
          <div className="mt-1 ml-4 pl-3 border-l border-white/12 space-y-0.5">
            {SETTINGS_SUBMENU_ITEMS.map((sub) => {
              const SubIcon = sub.icon;
              const isSubActive = section === 'settings' && settingsTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  title={sub.label}
                  onClick={() => handleSelectSettingsSubTab(sub.id)}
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
    </nav>
  );

  const userInitials = (me.user.fullName || 'RT')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <AppErrorBoundary>
      <div className="min-h-screen bg-[#F5F7F4] text-[#1F2937] flex">
        {/* Desktop Sidebar (Soft Pastel Eucalyptus Shell) */}
        <aside
          className={`no-print hidden lg:flex lg:flex-col rukunin-sidebar-shell shrink-0 sticky top-0 h-screen overflow-x-hidden rukunin-sidebar-smooth ${
            sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[264px]'
          }`}
        >
          {/* Brand Header */}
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

          {/* Active Workspace Switcher Card */}
          {!sidebarCollapsed && (
            <div className="px-3 pb-2.5">
              <div className="rukunin-sidebar-card rounded-xl px-3 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {active.logoUrl ? (
                    <span className="w-8 h-8 rounded-lg bg-white border border-[#BFD9CC] p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                      <img src={active.logoUrl} alt={active.tenantName} className="w-full h-full object-contain" />
                    </span>
                  ) : (
                    <span className="w-8 h-8 rounded-lg bg-[#D5E8DE] border border-[#BFD9CC] flex items-center justify-center shrink-0 text-[#2E6654]">
                      <Building2 className="w-4 h-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    {me.memberships.length > 1 ? (
                      <select
                        value={active.tenantId}
                        onChange={(e) => handleSwitchTenant(e.target.value)}
                        aria-label="Pilih lingkungan aktif"
                        className="w-full rounded-md bg-transparent text-xs font-bold text-[#23453C] focus:outline-none truncate cursor-pointer"
                      >
                        {me.memberships.map((m) => (
                          <option key={m.tenantId} value={m.tenantId} className="text-[#1F2937]">
                            {m.tenantName}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="text-xs font-bold text-[#23453C] truncate leading-snug">{active.tenantName}</p>
                    )}
                    <p className="text-[11px] text-[#4C7A6B] truncate">
                      {ROLE_LABELS[active.role] ?? active.role}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/onboarding')}
                    title="Tambah atau Gabung RT"
                    aria-label="Tambah atau Gabung RT"
                    className="rukunin-sidebar-icon-btn p-1.5 rounded-lg border transition-colors shrink-0"
                  >
                    <PlusCircle className="w-4 h-4" />
                  </button>
                </div>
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
            {renderSidebarNav(false)}
          </div>

          {/* Compact Docked Footer */}
          <div className="rukunin-sidebar-footer p-3 space-y-2.5">
            {(me.user.isPlatformAdmin || me.linkedResident) && (
              <div
                className={
                  sidebarCollapsed
                    ? 'flex flex-col items-center gap-1.5'
                    : me.user.isPlatformAdmin && me.linkedResident
                      ? 'grid grid-cols-2 gap-1.5'
                      : 'flex'
                }
              >
                {me.user.isPlatformAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate('/superadmin');
                    }}
                    title="Panel Super Admin"
                    className={`rukunin-sidebar-pill ${sidebarCollapsed ? 'p-2' : 'flex-1 px-2.5 py-1.5'} flex items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold transition-colors`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#3B7D65]" />
                    {!sidebarCollapsed && <span className="truncate">Super Admin</span>}
                  </button>
                )}
                {me.linkedResident && (
                  <button
                    type="button"
                    onClick={() => navigate('/warga-portal/beranda')}
                    title="Pratinjau Portal Warga"
                    className={`rukunin-sidebar-pill ${sidebarCollapsed ? 'p-2' : 'flex-1 px-2.5 py-1.5'} flex items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold transition-colors`}
                  >
                    <Smartphone className="w-3.5 h-3.5 shrink-0 text-[#3B7D65]" />
                    {!sidebarCollapsed && <span className="truncate">Portal Warga</span>}
                  </button>
                )}
              </div>
            )}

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
                    {userInitials}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#23453C] truncate leading-tight">{me.user.fullName}</p>
                    <p className="text-[10px] text-[#5B7A70] truncate mt-0.5">{me.user.email}</p>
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
                <div className="rukunin-sidebar-card rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {active.logoUrl && (
                      <span className="w-8 h-8 rounded-lg bg-white border border-[#BFD9CC] p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                        <img src={active.logoUrl} alt={active.tenantName} className="w-full h-full object-contain" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#23453C] truncate">{active.tenantName}</p>
                      <p className="text-[11px] text-[#4C7A6B]">{ROLE_LABELS[active.role] ?? active.role}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate('/onboarding');
                    }}
                    title="Tambah atau Gabung RT"
                    className="rukunin-sidebar-icon-btn p-1.5 rounded-lg border shrink-0"
                  >
                    <PlusCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {renderSidebarNav(true)}

              <div className="rukunin-sidebar-footer p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2 shrink-0">
                {(me.user.isPlatformAdmin || me.linkedResident) && (
                  <div className={me.user.isPlatformAdmin && me.linkedResident ? 'grid grid-cols-2 gap-1.5' : 'flex'}>
                    {me.user.isPlatformAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          navigate('/superadmin');
                        }}
                        className="rukunin-sidebar-pill min-h-[40px] flex-1 flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#3B7D65]" />
                        <span className="truncate">Super Admin</span>
                      </button>
                    )}
                    {me.linkedResident && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          navigate('/warga-portal/beranda');
                        }}
                        className="rukunin-sidebar-pill min-h-[40px] flex-1 flex items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors"
                      >
                        <Home className="w-3.5 h-3.5 shrink-0 text-[#3B7D65]" />
                        <span className="truncate">Portal Warga</span>
                      </button>
                    )}
                  </div>
                )}
                <div className="rukunin-sidebar-card rounded-xl p-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-[#4A8A73] flex items-center justify-center text-[11px] font-bold text-white shrink-0">
                      {userInitials}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#23453C] truncate">{me.user.fullName}</p>
                      <p className="text-[10px] text-[#5B7A70] truncate">{me.user.email}</p>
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

        {/* Main Workspace Content */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="no-print sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-[#DCE5E0] shadow-[0_1px_2px_rgba(15,41,36,0.03)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-[#173C35] hover:bg-[#F2F7F4]"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden sm:inline text-[#64748B] truncate max-w-[220px]">
                  {active.tenantName}
                </span>
                <span className="hidden sm:inline text-[#CBD5E1]">/</span>
                <span className="font-bold tracking-tight text-[#173C35] truncate">{currentNavLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#DCE5E0] bg-[#F5F8F6] px-3 py-1 text-xs font-medium text-[#3F4F49]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#2E765D]" />
                {ROLE_LABELS[active.role] ?? active.role} · <span className="font-mono-tabular text-[#173C35] font-semibold">{active.tenantCode}</span>
              </span>
              <React.Suspense fallback={null}>
                <NotificationBell onNavigate={(p) => navigate(p)} />
              </React.Suspense>
              <div className="lg:hidden">
                <ThemeToggle />
              </div>
            </div>
          </header>

          {me.isDemoReadOnly && (
            <div className="no-print border-b border-amber-300/70 bg-amber-50 px-4 sm:px-6 lg:px-8 py-2 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Mode Demo (Hanya Baca / Read-Only):</strong> Data pratinjau hanya dapat dilihat dan tidak dapat ditambah, diubah, atau dihapus.
              </span>
              <button
                type="button"
                onClick={() => {
                  void logOut().then(() => navigate('/daftar'));
                }}
                className="font-bold text-[#0E3B2E] underline underline-offset-2 hover:text-[#174D38]"
              >
                Daftar Akun RT Asli
              </button>
            </div>
          )}

          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-7xl w-full mx-auto">
            <React.Suspense fallback={<AppBootSkeleton label="Memuat modul..." />}>
            <div
              key={`${active.tenantId}:${section}:${section === 'ledger' ? ledgerTab : ''}:${section === 'siaga' ? siagaTab : ''}:${section === 'settings' ? settingsTab : ''}`}
              className="rukunin-page-enter"
            >
            {section === 'dashboard' && (
              <DashboardView
                key={active.tenantId}
                role={active.role}
                userName={me.user.fullName}
                tenantName={active.tenantName}
                tenantLogoUrl={active.logoUrl}
                onNavigate={handleNavigateSection}
                siagaRealtime={globalSiaga.realtime}
              />
            )}
            {section === 'households' && <HouseholdsView key={active.tenantId} />}
            {section === 'house_map' && (
              <HouseMapView
                key={active.tenantId}
                tenantId={active.tenantId}
                tenantName={active.tenantName}
                tenantCode={active.tenantCode}
                role={active.role}
              />
            )}
            {section === 'letters' && (
              <LettersView
                key={active.tenantId}
                role={active.role}
                currentUserId={me.user.id}
                defaultApplicantName={me.user.fullName}
                defaultHouseCode={me.linkedResident?.houseCode ?? null}
              />
            )}
            {section === 'complaints' && (
              <ResidentReportsView key={active.tenantId} role={active.role} currentUserId={me.user.id} />
            )}
            {section === 'guests' && (
              <GuestBookView
                key={active.tenantId}
                role={active.role}
                currentUserId={me.user.id}
                defaultHouseCode={me.linkedResident?.houseCode ?? null}
              />
            )}
            {section === 'polls' && <PollsView key={active.tenantId} role={active.role} />}
            {section === 'inventory' && (
              <InventoryView
                key={active.tenantId}
                role={active.role}
                defaultHouseCode={me.linkedResident?.houseCode ?? null}
              />
            )}
            {section === 'invoices' && <InvoicesView key={active.tenantId} role={active.role} />}
            {section === 'payments' && <PaymentsView key={active.tenantId} role={active.role} />}
            {section === 'ledger' && (
              <LedgerExpensesView
                key={active.tenantId}
                role={active.role}
                activeTab={ledgerTab}
                onTabChange={(nextTab) => {
                  setLedgerMenuOpen(true);
                  navigate(buildAdminPath('ledger', { ledgerTab: nextTab }));
                }}
              />
            )}
            {section === 'reports' && <ReportsView key={active.tenantId} tenantName={active.tenantName} role={active.role} />}
            {section === 'announcements' && <AnnouncementsView key={active.tenantId} role={active.role} />}
            {section === 'berita' && <NewsManagerView key={active.tenantId} />}
            {section === 'siaga' && (
              <SiagaWorkspace
                key={active.tenantId}
                subTab={siagaTab}
                onSubTabChange={(nextTab) => {
                  setSiagaMenuOpen(true);
                  navigate(buildAdminPath('siaga', { siagaTab: nextTab }));
                }}
                role={active.role}
                tenantId={active.tenantId}
                sharedRealtime={globalSiaga.realtime}
                sharedAudioControl={globalSiaga.audioControl}
              />
            )}
            {section === 'settings' && (
              <SettingsView
                key={active.tenantId}
                tenant={active}
                activeTab={settingsTab}
                onTenantUpdated={async () => {
                  await loadMe(active.tenantId);
                }}
              />
            )}
            </div>
            </React.Suspense>
          </main>
        </div>
      </div>

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Keluar dari Sesi RuangRT?"
        description="Anda akan keluar dari ruang kerja RT/RW saat ini dan perlu masuk kembali untuk mengakses data."
        confirmLabel="Ya, Keluar"
        danger
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          logOut();
        }}
        onCancel={() => setConfirmLogoutOpen(false)}
      />
      <React.Suspense fallback={null}>
        <QuickActionFab
          mode="admin"
          onNavigate={(target) => {
            if (target === 'sos') handleNavigateSection('siaga', 'sos');
            else if (target === 'ptt') handleNavigateSection('siaga', 'ptt');
            else if (target === 'ronda') handleNavigateSection('siaga', 'ronda');
            else if (target === 'bills') handleNavigateSection('invoices');
            else handleNavigateSection(target);
          }}
        />
      </React.Suspense>
      <OfflineIndicator />
    </AppErrorBoundary>
  );
}
