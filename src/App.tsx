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
  ChevronDown,
  CreditCard,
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
  MinusCircle,
  Newspaper,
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
import { AuthPage } from './components/AuthPage.tsx';
import { NewsDetailPage } from './components/NewsDetailPage.tsx';
import { NewsManagerView } from './components/NewsManagerView.tsx';
import { OnboardingView } from './components/OnboardingView.tsx';
import { PlatformAdminView } from './components/PlatformAdminView.tsx';
import { DashboardView, type AdminSection } from './components/DashboardView.tsx';
import { HouseholdsView } from './components/HouseholdsView.tsx';
import { InvoicesView } from './components/InvoicesView.tsx';
import { PaymentsView } from './components/PaymentsView.tsx';
import { LedgerExpensesView, type LedgerSubTab } from './components/LedgerExpensesView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { AnnouncementsView } from './components/AnnouncementsView.tsx';
import { SettingsView, type SettingsSubTab } from './components/SettingsView.tsx';
import { ResidentPortal } from './components/ResidentPortal.tsx';
import { SiagaWorkspace } from './components/siaga/SiagaWorkspace.tsx';
import { GlobalSiagaFloatingBar } from './components/siaga/GlobalSiagaFloatingBar.tsx';
import type { SiagaSubTab } from './components/siaga/types.ts';
import { useGlobalSiagaAudio } from './hooks/useGlobalSiagaAudio.ts';
import { RukuninLogo } from './components/RukuninLogo.tsx';
import { ThemeToggle } from './components/ThemeToggle.tsx';
import { AppBootSkeleton } from './components/Skeletons.tsx';
import { ConfirmDialog, OfflineIndicator } from './components/UIPrimitives.tsx';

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

const TOP_SIDEBAR_ITEMS: Array<{
  id: Exclude<AdminSection, 'ledger' | 'siaga' | 'settings' | 'reports' | 'announcements' | 'berita'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'households', label: 'Warga & Rumah', icon: Users },
  { id: 'invoices', label: 'Tagihan', icon: FileSpreadsheet },
  { id: 'payments', label: 'Pembayaran', icon: CreditCard },
];

const BOTTOM_SIDEBAR_ITEMS: Array<{
  id: 'reports' | 'announcements' | 'berita';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'reports', label: 'Laporan', icon: BarChart3 },
  { id: 'announcements', label: 'Pengumuman', icon: Megaphone },
  { id: 'berita', label: 'Berita Warga', icon: Newspaper },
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
const VALID_SIAGA_TABS = new Set<SiagaSubTab>(['overview', 'ptt', 'sos', 'chat', 'map', 'governance']);
const VALID_SETTINGS_TABS = new Set<SettingsSubTab>(['general', 'fees', 'invitations', 'members', 'audit']);

const ADMIN_SECTION_TO_PATH: Record<Exclude<AdminSection, 'ledger' | 'siaga' | 'settings'>, string> = {
  dashboard: '/dashboard',
  households: '/warga',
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
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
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
    if (authReady && authUser) {
      loadMe();
    }
  }, [authReady, authUser, loadMe]);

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
        <OfflineIndicator />
      </AppErrorBoundary>
    );
  }

  if (!me || !me.activeMembership || isOnboardingRoute) {
    return (
      <AppErrorBoundary>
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
        <OfflineIndicator />
      </AppErrorBoundary>
    );
  }

  const active = me.activeMembership;
  const isResidentOnly = active.role === 'resident';

  if (isResidentOnly || (isResidentPortalRoute && Boolean(me.linkedResident))) {
    return (
      <AppErrorBoundary>
        <ResidentPortal
          tenantId={active.tenantId}
          tenantName={active.tenantName}
          userEmail={me.user.email}
          userRole={active.role}
          onExitPreview={!isResidentOnly ? () => navigate('/dashboard') : undefined}
        />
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
          ? `Rukunin Siaga / ${SIAGA_SUBMENU_ITEMS.find((s) => s.id === siagaTab)?.label ?? 'Ringkasan'}`
          : [...TOP_SIDEBAR_ITEMS, ...BOTTOM_SIDEBAR_ITEMS].find((i) => i.id === section)?.label ?? 'Dashboard';

  const renderSidebarNav = (isMobile: boolean) => (
    <nav aria-label="Menu utama pengurus" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
      {TOP_SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = section === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              handleNavigateSection(item.id);
              if (isMobile) setMobileMenuOpen(false);
            }}
            className={`w-full ${isMobile ? 'min-h-[44px]' : ''} flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#2E765D] text-white shadow-xs'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </button>
        );
      })}

      {/* Collapsible Dropdown Submenu for Kas & Transaksi */}
      <div>
        <button
          type="button"
          aria-expanded={ledgerMenuOpen}
          onClick={() => {
            const nextOpen = !ledgerMenuOpen;
            setLedgerMenuOpen(nextOpen);
            if (nextOpen && section !== 'ledger') {
              navigate(buildAdminPath('ledger', { ledgerTab }));
            }
          }}
          className={`w-full ${isMobile ? 'min-h-[44px]' : ''} flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            section === 'ledger'
              ? 'bg-white/15 text-white'
              : 'text-white/80 hover:bg-white/10 hover:text-white'
          }`}
        >
          <span className="inline-flex items-center gap-3">
            <Wallet className="w-4 h-4 shrink-0" />
            <span>Kas & Transaksi</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-white/70 transition-transform duration-150 ${
              ledgerMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {ledgerMenuOpen && (
          <div className="mt-1 ml-5 pl-3 border-l border-white/15 space-y-1">
            {visibleLedgerSubItems.map((sub) => {
              const SubIcon = sub.icon;
              const isSubActive = section === 'ledger' && ledgerTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleSelectLedgerSubTab(sub.id)}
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

      {BOTTOM_SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = section === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              handleNavigateSection(item.id);
              if (isMobile) setMobileMenuOpen(false);
            }}
            className={`w-full ${isMobile ? 'min-h-[44px]' : ''} flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-[#2E765D] text-white shadow-xs'
                : 'text-white/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{item.label}</span>
          </button>
        );
      })}

      {/* Collapsible Dropdown Submenu for Rukunin Siaga */}
      <div className="pt-2 mt-2 border-t border-white/10">
        <button
          type="button"
          aria-expanded={siagaMenuOpen}
          onClick={() => {
            const nextOpen = !siagaMenuOpen;
            setSiagaMenuOpen(nextOpen);
            if (nextOpen && section !== 'siaga') {
              navigate(buildAdminPath('siaga', { siagaTab }));
            }
          }}
          className={`w-full ${isMobile ? 'min-h-[44px]' : ''} flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            section === 'siaga'
              ? 'bg-white/15 text-white'
              : 'text-white/80 hover:bg-white/10 hover:text-white'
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
            {SIAGA_SUBMENU_ITEMS.map((sub) => {
              const SubIcon = sub.icon;
              const isSubActive = section === 'siaga' && siagaTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleSelectSiagaSubTab(sub.id)}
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

      {/* Collapsible Dropdown Submenu for Pengaturan */}
      <div className="pt-2 mt-2 border-t border-white/10">
        <button
          type="button"
          aria-expanded={settingsMenuOpen}
          onClick={() => {
            const nextOpen = !settingsMenuOpen;
            setSettingsMenuOpen(nextOpen);
            if (nextOpen && section !== 'settings') {
              navigate(buildAdminPath('settings', { settingsTab }));
            }
          }}
          className={`w-full ${isMobile ? 'min-h-[44px]' : ''} flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            section === 'settings'
              ? 'bg-white/15 text-white'
              : 'text-white/80 hover:bg-white/10 hover:text-white'
          }`}
        >
          <span className="inline-flex items-center gap-3">
            <Settings className="w-4 h-4 shrink-0" />
            <span>Pengaturan</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-white/70 transition-transform duration-150 ${
              settingsMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {settingsMenuOpen && (
          <div className="mt-1 ml-5 pl-3 border-l border-white/15 space-y-1">
            {SETTINGS_SUBMENU_ITEMS.map((sub) => {
              const SubIcon = sub.icon;
              const isSubActive = section === 'settings' && settingsTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleSelectSettingsSubTab(sub.id)}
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
    </nav>
  );

  return (
    <AppErrorBoundary>
      <div className="min-h-screen bg-[#F5F7F4] text-[#1F2937] flex">
        {/* Desktop Sidebar (#173C35 Forest) */}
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

          {/* Active Tenant Selector */}
          {!sidebarCollapsed && (
            <div className="px-4 py-4 border-b border-white/10 space-y-2">
              <label className="block text-[11px] font-medium text-white/60">
                Lingkungan Aktif ({ROLE_LABELS[active.role] ?? active.role})
              </label>
              {me.memberships.length > 1 ? (
                <select
                  value={active.tenantId}
                  onChange={(e) => handleSwitchTenant(e.target.value)}
                  className="w-full rounded-lg bg-white/10 border border-white/15 px-2.5 py-1.5 text-xs font-medium text-white focus:outline-none"
                >
                  {me.memberships.map((m) => (
                    <option key={m.tenantId} value={m.tenantId} className="text-[#1F2937]">
                      {m.tenantName}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs font-semibold text-white truncate">{active.tenantName}</p>
              )}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/onboarding')}
                  className="inline-flex items-center gap-1 text-[11px] text-white/75 hover:text-white"
                >
                  <PlusCircle className="w-3 h-3" />
                  <span>Tambah / Gabung RT</span>
                </button>
              </div>
            </div>
          )}

          <div
            className={
              sidebarCollapsed
                ? 'flex-1 overflow-y-auto [&_button_svg+span]:hidden [&_button>span:not(:has(svg))]:hidden [&_svg.lucide-chevron-down]:hidden [&_button]:justify-center [&_div.ml-5]:ml-0 [&_div.ml-5]:pl-0 [&_div.ml-5]:border-l-0'
                : 'flex-1 overflow-y-auto'
            }
          >
            {renderSidebarNav(false)}
          </div>

          <div className="p-4 border-t border-white/10 space-y-3">
            {me.user.isPlatformAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/superadmin');
                }}
                title="Panel Super Admin"
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#2E765D] hover:bg-[#245f4b] px-3 py-2 text-xs font-semibold text-white transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {!sidebarCollapsed && <span>Panel Super Admin</span>}
              </button>
            )}
            {me.linkedResident && (
              <button
                type="button"
                onClick={() => navigate('/warga-portal/beranda')}
                title="Pratinjau Portal Warga"
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-medium text-white transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                {!sidebarCollapsed && <span>Pratinjau Portal Warga</span>}
              </button>
            )}
            <div className="hidden" />
            <div className={`flex pt-1 ${sidebarCollapsed ? 'flex-col items-center gap-2' : 'items-center justify-between gap-2'}`}>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white truncate">{me.user.fullName}</p>
                  <p className="text-[11px] text-white/60 truncate">{me.user.email}</p>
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
              <div className="px-4 py-3 border-b border-white/10">
                <p className="text-xs font-semibold truncate">{active.tenantName}</p>
                <p className="text-[11px] text-white/70">{ROLE_LABELS[active.role] ?? active.role}</p>
              </div>

              {renderSidebarNav(true)}

              <div className="p-4 border-t border-white/10 space-y-2.5">
                {me.user.isPlatformAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/superadmin');
                }}
                title="Panel Super Admin"
                className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#2E765D] hover:bg-[#245f4b] px-3 py-2 text-xs font-semibold text-white transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {!sidebarCollapsed && <span>Panel Super Admin</span>}
              </button>
            )}
            {me.linkedResident && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      navigate('/warga-portal/beranda');
                    }}
                    className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-white/10 text-xs font-medium text-white"
                  >
                    <Home className="w-4 h-4" />
                    <span>Buka Portal Warga</span>
                  </button>
                )}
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

        {/* Main Workspace Content */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="no-print sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-lg text-[#173C35] hover:bg-[#F5F7F4]"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-sm min-w-0">
                <span className="hidden sm:inline text-[#64748B] truncate max-w-[220px]">
                  {active.tenantName}
                </span>
                <span className="hidden sm:inline text-[#CBD5E1]">/</span>
                <span className="font-semibold text-[#173C35] truncate">{currentNavLabel}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <span className="hidden md:inline text-xs text-[#64748B]">
                {ROLE_LABELS[active.role] ?? active.role} · {active.tenantCode}
              </span>
              <div className="hidden" />
            </div>
          </header>

          <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-7xl w-full mx-auto">
            {section === 'dashboard' && (
              <DashboardView
                role={active.role}
                onNavigate={handleNavigateSection}
                siagaRealtime={globalSiaga.realtime}
              />
            )}
            {section === 'households' && <HouseholdsView />}
            {section === 'invoices' && <InvoicesView role={active.role} />}
            {section === 'payments' && <PaymentsView role={active.role} />}
            {section === 'ledger' && (
              <LedgerExpensesView
                role={active.role}
                activeTab={ledgerTab}
                onTabChange={(nextTab) => {
                  setLedgerMenuOpen(true);
                  navigate(buildAdminPath('ledger', { ledgerTab: nextTab }));
                }}
              />
            )}
            {section === 'reports' && <ReportsView tenantName={active.tenantName} role={active.role} />}
            {section === 'announcements' && <AnnouncementsView role={active.role} />}
            {section === 'berita' && <NewsManagerView />}
            {section === 'siaga' && (
              <SiagaWorkspace
                subTab={siagaTab}
                onSubTabChange={(nextTab) => {
                  setSiagaMenuOpen(true);
                  navigate(buildAdminPath('siaga', { siagaTab: nextTab }));
                }}
                role={active.role}
                tenantId={active.tenantId}
                sharedRealtime={globalSiaga.realtime}
              />
            )}
            {section === 'settings' && (
              <SettingsView
                tenant={active}
                activeTab={settingsTab}
                onTenantUpdated={async () => {
                  await loadMe(active.tenantId);
                }}
              />
            )}
          </main>
        </div>
      </div>

      <GlobalSiagaFloatingBar
        receivingFrom={globalSiaga.receivingFrom}
        activeSosBanner={globalSiaga.activeSosBanner}
        audioUnlocked={globalSiaga.audioUnlocked}
        audioMuted={globalSiaga.audioMuted}
        onUnlockAudio={globalSiaga.unlockAudio}
        onToggleMute={() => globalSiaga.setAudioMuted((m) => !m)}
        onDismissSos={globalSiaga.dismissSosBanner}
        onOpenSiagaSos={() => handleNavigateSection('siaga', 'sos')}
      />

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Keluar dari Sesi Rukunin?"
        description="Anda akan keluar dari ruang kerja RT/RW saat ini dan perlu masuk kembali untuk mengakses data."
        confirmLabel="Ya, Keluar"
        danger
        onConfirm={() => {
          setConfirmLogoutOpen(false);
          logOut();
        }}
        onCancel={() => setConfirmLogoutOpen(false)}
      />
      <OfflineIndicator />
    </AppErrorBoundary>
  );
}
