import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Activity,
  ArrowLeft,
  Bot,
  Building2,
  CheckCircle2,
  Home,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PauseCircle,
  PenTool,
  PlusCircle,
  PowerOff,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { apiJson, logOut } from '../lib/firebase.ts';
import { formatDateTimeId } from '../lib/format.ts';
import { RukuninLogo } from './RukuninLogo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { AnimatedNumber, ConfirmDialog, FloatingToast, Modal, PaginationBar, usePagination } from './UIPrimitives.tsx';
import { SignatureModal } from './SignatureManager.tsx';
import { PlatformAndroidAppTab } from './PlatformAndroidAppTab.tsx';

function AdminPill({
  tone,
  children,
}: {
  tone: 'success' | 'warning' | 'danger' | 'neutral';
  children: React.ReactNode;
}) {
  const cls =
    tone === 'success'
      ? 'bg-[#E8F1EE] text-[#173C35]'
      : tone === 'warning'
        ? 'bg-amber-100 text-[#B45309]'
        : tone === 'danger'
          ? 'bg-red-100 text-[#DC2626]'
          : 'bg-slate-100 text-[#64748B]';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${cls}`}>
      {children}
    </span>
  );
}

type PlatformTab = 'overview' | 'tenants' | 'wa' | 'android' | 'users' | 'logs';

interface WaStatus {
  status: 'disconnected' | 'connecting' | 'qr_ready' | 'pairing_ready' | 'connected';
  qrCode: string | null;
  pairingCode: string | null;
  botPhoneNumber: string | null;
  adminNotifyPhone: string | null;
  lastConnectedAt: string | null;
  lastError: string | null;
}

interface PlatformOverview {
  tenants: {
    total: number;
    pending: number;
    active: number;
    suspended: number;
    rejected: number;
  };
  users: {
    total: number;
    admins: number;
    active: number;
  };
  households: number;
  residents: number;
  waStatus: WaStatus['status'];
}

interface PlatformTenantRow {
  id: string;
  name: string;
  tenantCode: string;
  address: string | null;
  district: string | null;
  city: string | null;
  status: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  memberCount: number;
  householdCount: number;
  residentCount: number;
  creatorName: string | null;
  creatorEmail: string | null;
  creatorPhone: string | null;
}

interface PlatformUserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  isPlatformAdmin: boolean;
  createdAt: string;
  tenantCount: number;
}

interface PlatformAuditLogRow {
  id: string;
  tenantId: string | null;
  tenantName: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  reason: string | null;
  createdAt: string;
}

interface PlatformAdminViewProps {
  currentUserId: string;
  userName: string;
  userEmail: string;
  hasActiveMembership: boolean;
  onBack?: () => void;
  onOpenOnboarding: () => void;
}

const TENANT_STATUS_LABEL: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  active: { label: 'Aktif', tone: 'success' },
  pending_review: { label: 'Menunggu', tone: 'warning' },
  rejected: { label: 'Ditolak', tone: 'danger' },
  suspended: { label: 'Ditangguhkan', tone: 'neutral' },
};

export const PlatformAdminView: React.FC<PlatformAdminViewProps> = ({
  currentUserId,
  userName,
  userEmail,
  hasActiveMembership,
  onBack,
  onOpenOnboarding,
}) => {
  const [tab, setTab] = useState<PlatformTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [wa, setWa] = useState<WaStatus | null>(null);
  const [adminPhone, setAdminPhone] = useState('');
  const [botPhone, setBotPhone] = useState('');

  const [tenantsList, setTenantsList] = useState<PlatformTenantRow[]>([]);
  const [tenantFilter, setTenantFilter] = useState<'all' | 'pending_review' | 'active' | 'rejected' | 'suspended'>('all');
  const [tenantSearch, setTenantSearch] = useState('');

  const [usersList, setUsersList] = useState<PlatformUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [logsList, setLogsList] = useState<PlatformAuditLogRow[]>([]);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PlatformTenantRow | null>(null);
  const [noteModal, setNoteModal] = useState<{
    tenant: PlatformTenantRow;
    action: 'reject' | 'suspend';
    note: string;
  } | null>(null);

  const loadAll = useCallback(async (syncInputs = false) => {
    try {
      const [ovRes, waRes, tnRes, usRes, logRes] = await Promise.all([
        apiJson<{ overview: PlatformOverview }>('/api/v1/platform/overview'),
        apiJson<{ wa: WaStatus }>('/api/v1/platform/wa/status'),
        apiJson<{ tenants: PlatformTenantRow[] }>('/api/v1/platform/tenants'),
        apiJson<{ users: PlatformUserRow[] }>('/api/v1/platform/users'),
        apiJson<{ logs: PlatformAuditLogRow[] }>('/api/v1/platform/audit-logs'),
      ]);
      setOverview(ovRes.overview);
      setWa(waRes.wa);
      setTenantsList(tnRes.tenants);
      setUsersList(usRes.users);
      setLogsList(logRes.logs);
      if (syncInputs) {
        if (waRes.wa.adminNotifyPhone) setAdminPhone(waRes.wa.adminNotifyPhone);
        if (waRes.wa.botPhoneNumber) setBotPhone(waRes.wa.botPhoneNumber);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data Super Admin.');
    }
  }, []);

  const loadWaStatus = useCallback(async () => {
    try {
      const res = await apiJson<{ wa: WaStatus }>('/api/v1/platform/wa/status');
      setWa(res.wa);
    } catch {
      // ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    void loadAll(true);
  }, [loadAll]);

  useEffect(() => {
    if (!wa) return;
    if (wa.status === 'connecting' || wa.status === 'qr_ready' || wa.status === 'pairing_ready') {
      const timer = setInterval(() => {
        void loadWaStatus();
      }, 3000);
      return () => clearInterval(timer);
    }
  }, [wa, loadWaStatus]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiJson<{ wa: WaStatus }>('/api/v1/platform/wa/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          adminNotifyPhone: adminPhone,
          botPhoneNumber: botPhone,
        }),
      });
      setWa(res.wa);
      setMessage('Nomor WhatsApp Admin & Bot berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setBusy(false);
    }
  };

  const handleConnect = async (mode: 'qr' | 'pairing') => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiJson<{ wa: WaStatus }>('/api/v1/platform/wa/connect', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          botPhoneNumber: botPhone,
        }),
      });
      setWa(res.wa);
      setMessage(
        mode === 'qr'
          ? 'Membuat QR Code WhatsApp. Scan menggunakan Perangkat Tertaut di WhatsApp bot.'
          : 'Meminta kode pairing 8 digit. Tunggu beberapa detik hingga kode muncul.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungkan bot.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiJson<{ wa: WaStatus }>('/api/v1/platform/wa/disconnect', {
        method: 'POST',
      });
      setWa(res.wa);
      setMessage('Sesi bot WhatsApp berhasil diputuskan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memutuskan sesi bot.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestSend = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiJson('/api/v1/platform/wa/test', {
        method: 'POST',
        body: JSON.stringify({ phone: adminPhone }),
      });
      setMessage('Pesan tes berhasil dikirim ke nomor WhatsApp Admin!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan tes.');
    } finally {
      setBusy(false);
    }
  };

  const handleReviewTenant = async (
    id: string,
    action: 'approve' | 'reject' | 'suspend' | 'activate',
    note?: string,
  ) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/v1/platform/tenants/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ action, note }),
      });
      setNoteModal(null);
      await loadAll(false);
      setMessage('Status lingkungan RT berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status RT.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTenant = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/v1/platform/tenants/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      setDeleteTarget(null);
      await loadAll(false);
      setMessage('Lingkungan RT berhasil dihapus permanen.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus RT.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUser = async (
    userId: string,
    patch: { isActive?: boolean; isPlatformAdmin?: boolean },
  ) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/v1/platform/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadAll(false);
      setMessage('Status akun pengguna berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui pengguna.');
    } finally {
      setBusy(false);
    }
  };

  const pendingTenants = useMemo(
    () => tenantsList.filter((t) => t.status === 'pending_review'),
    [tenantsList],
  );

  const filteredTenants = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    return tenantsList.filter((t) => {
      if (tenantFilter !== 'all' && t.status !== tenantFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.tenantCode.toLowerCase().includes(q) ||
        (t.city ?? '').toLowerCase().includes(q) ||
        (t.creatorName ?? '').toLowerCase().includes(q) ||
        (t.creatorEmail ?? '').toLowerCase().includes(q)
      );
    });
  }, [tenantsList, tenantFilter, tenantSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return usersList;
    return usersList.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q),
    );
  }, [usersList, userSearch]);

  const {
    page: tenantPage,
    setPage: setTenantPage,
    totalPages: tenantTotalPages,
    totalItems: tenantTotalItems,
    pageItems: pagedTenants,
  } = usePagination(filteredTenants, 10);

  const {
    page: userPage,
    setPage: setUserPage,
    totalPages: userTotalPages,
    totalItems: userTotalItems,
    pageItems: pagedUsers,
  } = usePagination(filteredUsers, 10);

  const {
    page: logPage,
    setPage: setLogPage,
    totalPages: logTotalPages,
    totalItems: logTotalItems,
    pageItems: pagedLogs,
  } = usePagination(logsList, 10);

  useEffect(() => {
    setTenantPage(1);
  }, [tenantFilter, tenantSearch, setTenantPage]);

  useEffect(() => {
    setUserPage(1);
  }, [userSearch, setUserPage]);

  const navItems: Array<{
    id: PlatformTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    dot?: 'connected' | 'pending' | 'off';
  }> = [
    { id: 'overview', label: 'Ringkasan Platform', icon: LayoutDashboard },
    { id: 'tenants', label: 'Persetujuan & RT', icon: Building2, badge: pendingTenants.length },
    {
      id: 'wa',
      label: 'Bot WhatsApp',
      icon: Bot,
      dot: wa?.status === 'connected' ? 'connected' : wa?.status === 'disconnected' ? 'off' : 'pending',
    },
    { id: 'android', label: 'Aplikasi Android', icon: Smartphone },
    { id: 'users', label: 'Pengguna Platform', icon: Users },
    { id: 'logs', label: 'Log Aktivitas', icon: Activity },
  ];

  const currentTabTitle = navItems.find((n) => n.id === tab)?.label ?? 'Ringkasan Platform';

  const renderSidebarNav = (isMobile: boolean) => (
    <nav aria-label="Menu Super Admin" className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id);
              if (isMobile) setMobileMenuOpen(false);
            }}
            className={`w-full ${isMobile ? 'min-h-[42px]' : ''} flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-[13px] font-medium border transition-colors whitespace-nowrap ${
              isActive
                ? 'rukunin-nav-active font-semibold'
                : 'border-transparent text-white/75 hover:bg-white/[0.07] hover:text-white'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Icon className="w-[17px] h-[17px] shrink-0 opacity-90" />
              <span>{item.label}</span>
            </span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#B45309] text-white text-[10px] font-bold tabular-nums">
                {item.badge}
              </span>
            )}
            {item.dot && (
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  item.dot === 'connected'
                    ? 'bg-emerald-400'
                    : item.dot === 'pending'
                      ? 'bg-amber-400 animate-pulse'
                      : 'bg-white/35'
                }`}
              />
            )}
          </button>
        );
      })}
    </nav>
  );

  const adminInitials = (userName || 'SA')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const renderSidebarFooter = (isMobile: boolean) => (
    <div className="rukunin-sidebar-footer p-3 space-y-2.5">
      <div
        className={
          !isMobile && sidebarCollapsed
            ? 'flex flex-col items-center gap-1.5'
            : hasActiveMembership && onBack
              ? 'grid grid-cols-2 gap-1.5'
              : 'flex'
        }
      >
        {hasActiveMembership && onBack && (
          <button
            type="button"
            onClick={() => {
              if (isMobile) setMobileMenuOpen(false);
              onBack();
            }}
            title="Kembali ke Dashboard RT"
            className={`rukunin-sidebar-pill ${!isMobile && sidebarCollapsed ? 'p-2' : 'flex-1 px-2.5 py-1.5'} flex items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold transition-colors`}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0 text-[#3B7D65]" />
            {(isMobile || !sidebarCollapsed) && <span className="truncate">Dashboard RT</span>}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (isMobile) setMobileMenuOpen(false);
            onOpenOnboarding();
          }}
          title="Daftar atau Gabung RT"
          className={`rukunin-sidebar-pill ${!isMobile && sidebarCollapsed ? 'p-2' : 'flex-1 px-2.5 py-1.5'} flex items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold transition-colors`}
        >
          <PlusCircle className="w-3.5 h-3.5 shrink-0 text-[#3B7D65]" />
          {(isMobile || !sidebarCollapsed) && <span className="truncate">Tambah RT</span>}
        </button>
      </div>

      <div
        className={`rukunin-sidebar-card rounded-xl ${
          !isMobile && sidebarCollapsed
            ? 'p-1.5 flex flex-col items-center gap-1.5'
            : 'p-2 flex items-center justify-between gap-2'
        }`}
      >
        {(isMobile || !sidebarCollapsed) && (
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#4A8A73] border border-white/20 flex items-center justify-center text-[11px] font-bold text-white shrink-0">
              {adminInitials}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#23453C] truncate leading-tight">{userName}</p>
              <p className="text-[10px] text-[#5B7A70] truncate mt-0.5">{userEmail}</p>
            </div>
          </div>
        )}
        <div className={`flex items-center shrink-0 ${!isMobile && sidebarCollapsed ? 'flex-col gap-1.5' : 'gap-1'}`}>
          <ThemeToggle variant="sidebar" />
          <button
            type="button"
            onClick={() => {
              if (isMobile) setMobileMenuOpen(false);
              setConfirmLogoutOpen(true);
            }}
            title="Keluar Akun"
            aria-label="Keluar dari akun"
            className="rukunin-sidebar-icon-btn p-2 rounded-xl border transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#F3F6F3] text-[#2B3B36] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col rukunin-sidebar-shell shrink-0 sticky top-0 h-screen overflow-x-hidden rukunin-sidebar-smooth ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[264px]'
        }`}
      >
        <div
          className={`h-16 flex items-center ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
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
          <div className="px-3 pb-2.5">
            <div className="rukunin-sidebar-card rounded-xl px-3 py-2.5 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#D5E8DE] border border-[#BFD9CC] flex items-center justify-center shrink-0 text-[#2E6654]">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#23453C] leading-snug">Super Admin</p>
                <p className="text-[11px] text-[#4C7A6B] truncate">Kontrol Platform RuangRT</p>
              </div>
            </div>
          </div>
        )}

        <div
          className={
            sidebarCollapsed
              ? 'flex-1 overflow-y-auto [&_button_svg+span]:hidden [&_button>span:not(:has(svg))]:hidden [&_button]:justify-center'
              : 'flex-1 overflow-y-auto'
          }
        >
          {renderSidebarNav(false)}
        </div>

        {renderSidebarFooter(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-[1050] flex">
          <div className="fixed inset-0 bg-black/35 rukunin-modal-backdrop" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-72 max-w-[84vw] rukunin-sidebar-shell flex flex-col h-[100dvh] z-10 rukunin-modal-panel">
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
              <div className="rukunin-sidebar-card rounded-xl px-3 py-2 flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#2E6654] shrink-0" />
                <span className="text-xs font-bold text-[#23453C]">Panel Super Admin RuangRT</span>
              </div>
            </div>
            {renderSidebarNav(true)}
            {renderSidebarFooter(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-sm border-b border-[#DCE5E0] shadow-[0_1px_2px_rgba(15,41,36,0.03)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu"
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-lg text-[#173C35] hover:bg-[#F5F7F4]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#64748B]">Super Admin</span>
              <span className="hidden sm:inline text-[#CBD5E1]">/</span>
              <span className="font-semibold text-[#173C35] truncate">{currentTabTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSignatureModalOpen(true)}
              title="Tanda Tangan Saya"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#173C35] hover:bg-[#F5F7F4]"
            >
              <PenTool className="w-3.5 h-3.5 text-[#2E7D5B]" />
              <span className="hidden sm:inline">Tanda Tangan</span>
            </button>
            <button
              type="button"
              onClick={() => void loadAll(false)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#173C35] hover:bg-[#F5F7F4]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>
            <div className="lg:hidden">
              <ThemeToggle />
            </div>
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(true)}
              title="Keluar Akun"
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DC2626]/30 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 min-w-0 px-3.5 sm:px-6 lg:px-8 py-5 sm:py-6 max-w-7xl w-full mx-auto space-y-5 sm:space-y-6">
          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-sm text-[#DC2626] flex items-center justify-between gap-3">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="text-xs font-bold underline">
                Tutup
              </button>
            </div>
          )}
          <FloatingToast message={message} tone="success" onClose={() => setMessage(null)} />

          <div key={tab} className="rukunin-page-enter space-y-6">
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Total Lingkungan RT',
                    value: overview?.tenants.total ?? 0,
                    sub: `${overview?.tenants.active ?? 0} aktif · ${overview?.tenants.suspended ?? 0} ditangguhkan`,
                    icon: Building2,
                    tone: 'bg-[#E8F1EE] text-[#173C35]',
                    motif: 'rukunin-motif-community',
                    stagger: 'rukunin-stagger-1',
                  },
                  {
                    label: 'Menunggu Persetujuan',
                    value: overview?.tenants.pending ?? 0,
                    sub: (overview?.tenants.pending ?? 0) > 0 ? 'Perlu review Super Admin' : 'Semua pengajuan terproses',
                    icon: ShieldAlert,
                    tone: 'bg-amber-100 text-[#B45309]',
                    motif: 'rukunin-motif-alert',
                    stagger: 'rukunin-stagger-2',
                  },
                  {
                    label: 'Total Akun Pengguna',
                    value: overview?.users.total ?? 0,
                    sub: `${overview?.users.admins ?? 0} Super Admin · ${overview?.users.active ?? 0} aktif`,
                    icon: Users,
                    tone: 'bg-blue-50 text-blue-700',
                    motif: 'rukunin-motif-grid',
                    stagger: 'rukunin-stagger-3',
                  },
                  {
                    label: 'Rumah & Data Warga',
                    value: overview?.residents ?? 0,
                    sub: `${overview?.households ?? 0} rumah tangga terdaftar`,
                    icon: Home,
                    tone: 'bg-[#E8F1EE] text-[#2E765D]',
                    motif: 'rukunin-motif-finance',
                    stagger: 'rukunin-stagger-4',
                  },
                ].map((stat) => {
                  const StatIcon = stat.icon;
                  return (
                    <div
                      key={stat.label}
                      className={`rukunin-stagger-item ${stat.stagger} rukunin-card-interactive rukunin-card-stat ${stat.motif} rounded-2xl border bg-white p-5 space-y-3`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#64748B]">{stat.label}</span>
                        <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${stat.tone}`}>
                          <StatIcon className="w-4 h-4" />
                        </span>
                      </div>
                      <p className="text-2xl font-bold text-[#173C35] tabular-nums">
                        <AnimatedNumber value={stat.value} />
                      </p>
                      <p className="text-xs text-[#64748B]">{stat.sub}</p>
                    </div>
                  );
                })}
              </div>

              <div className="rukunin-stagger-item rukunin-stagger-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Pending Approvals Quick Panel */}
                <div className="lg:col-span-7 rukunin-card-info rukunin-motif-community rounded-2xl border bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-[#173C35]">Pengajuan RT Terbaru</h2>
                      <p className="text-xs text-[#64748B]">Setujui atau tolak pendaftaran lingkungan RT baru.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('tenants')}
                      className="text-xs font-semibold text-[#2E765D] hover:underline"
                    >
                      Lihat Semua ({tenantsList.length})
                    </button>
                  </div>

                  {pendingTenants.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#E2E8F0] p-6 text-center text-xs text-[#64748B]">
                      Belum ada pendaftaran RT yang menunggu persetujuan saat ini.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {pendingTenants.slice(0, 5).map((pt) => (
                        <div
                          key={pt.id}
                          className="rounded-xl border border-[#F59E0B]/40 bg-amber-50/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-0.5">
                            <p className="text-sm font-bold text-[#173C35]">
                              {pt.name} <span className="font-mono-tabular text-xs font-medium text-[#64748B]">({pt.tenantCode})</span>
                            </p>
                            <p className="text-xs text-[#52605A]">
                              {[pt.address, pt.district, pt.city].filter(Boolean).join(', ') || 'Alamat belum diisi'}
                            </p>
                            {pt.creatorName && (
                              <p className="text-[11px] text-[#64748B]">
                                Pendaftar: {pt.creatorName} ({pt.creatorEmail}) {pt.creatorPhone ? `· ${pt.creatorPhone}` : ''}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleReviewTenant(pt.id, 'approve')}
                              className="min-h-[36px] px-3 rounded-lg bg-[#173C35] text-white text-xs font-semibold hover:bg-[#1f4f46]"
                            >
                              Setujui
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setNoteModal({ tenant: pt, action: 'reject', note: '' })}
                              className="min-h-[36px] px-3 rounded-lg border border-[#DC2626]/40 text-[#DC2626] text-xs font-semibold hover:bg-red-50"
                            >
                              Tolak
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* WhatsApp Bot Summary Card */}
                <div className="lg:col-span-5 rukunin-card-interactive rukunin-card-info rukunin-motif-siaga rounded-2xl border bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-[#173C35]">Bot WhatsApp Baileys</h2>
                    <AdminPill
                      tone={wa?.status === 'connected' ? 'success' : wa?.status === 'disconnected' ? 'neutral' : 'warning'}
                    >
                      {wa?.status === 'connected' ? 'Terhubung' : wa?.status === 'disconnected' ? 'Terputus' : 'Proses Pairing'}
                    </AdminPill>
                  </div>
                  <div className="rounded-xl bg-[#F5F7F4] border border-[#E2E8F0] p-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Nomor WA Admin</span>
                      <span className="font-semibold text-[#173C35] tabular-nums">{wa?.adminNotifyPhone || 'Belum diatur'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Nomor WA Bot</span>
                      <span className="font-semibold text-[#173C35] tabular-nums">{wa?.botPhoneNumber || 'Belum diatur'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Koneksi Terakhir</span>
                      <span className="font-medium text-[#52605A]">
                        {wa?.lastConnectedAt ? formatDateTimeId(wa.lastConnectedAt) : '-'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('wa')}
                    className="w-full min-h-[42px] rounded-xl bg-[#173C35] text-white text-xs font-semibold hover:bg-[#1f4f46]"
                  >
                    Kelola QR &amp; Pairing Code Bot WA
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'tenants' && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="p-5 border-b border-[#E2E8F0] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-[#173C35]">Persetujuan &amp; Daftar Lingkungan RT</h2>
                    <p className="text-xs text-[#64748B]">Verifikasi pengajuan RT baru, tangguhkan RT bermasalah, atau bersihkan RT uji coba.</p>
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={tenantSearch}
                      onChange={(e) => setTenantSearch(e.target.value)}
                      placeholder="Cari nama RT, kode, kota, pendaftar..."
                      className="w-full min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 text-xs focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'all' as const, label: `Semua (${tenantsList.length})` },
                    { id: 'pending_review' as const, label: `Menunggu (${tenantsList.filter((t) => t.status === 'pending_review').length})` },
                    { id: 'active' as const, label: `Aktif (${tenantsList.filter((t) => t.status === 'active').length})` },
                    { id: 'rejected' as const, label: `Ditolak (${tenantsList.filter((t) => t.status === 'rejected').length})` },
                    { id: 'suspended' as const, label: `Ditangguhkan (${tenantsList.filter((t) => t.status === 'suspended').length})` },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTenantFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        tenantFilter === f.id
                          ? 'bg-[#173C35] text-white'
                          : 'bg-[#F5F7F4] text-[#52605A] hover:bg-[#E8F1EE]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="rukunin-table">
                  <thead>
                    <tr>
                      <th>Lingkungan RT</th>
                      <th>Pendaftar</th>
                      <th className="text-right">Rumah / Warga</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTenants.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center text-xs text-[#64748B] py-8">
                          Tidak ada RT yang sesuai filter.
                        </td>
                      </tr>
                    ) : (
                      pagedTenants.map((t) => {
                        const badge = TENANT_STATUS_LABEL[t.status] ?? { label: t.status, tone: 'neutral' as const };
                        return (
                          <tr key={t.id}>
                            <td>
                              <p className="font-bold text-[#173C35]">{t.name}</p>
                              <p className="text-xs text-[#64748B]">
                                <span className="font-mono-tabular">{t.tenantCode}</span> · {[t.district, t.city].filter(Boolean).join(', ') || 'Wilayah belum diisi'}
                              </p>
                              {t.reviewNote && (
                                <p className="text-[11px] text-[#52605A] mt-0.5 italic">{t.reviewNote}</p>
                              )}
                            </td>
                            <td>
                              <p className="text-xs font-semibold text-[#202925]">{t.creatorName || '-'}</p>
                              <p className="text-[11px] text-[#64748B]">{t.creatorEmail || '-'}</p>
                              {t.creatorPhone && <p className="text-[11px] text-[#64748B]">{t.creatorPhone}</p>}
                            </td>
                            <td className="text-right tabular-nums text-xs">
                              <span className="font-semibold text-[#173C35]">{t.householdCount}</span> rumah ·{' '}
                              <span className="font-semibold text-[#173C35]">{t.residentCount}</span> warga
                            </td>
                            <td>
                              <AdminPill tone={badge.tone}>{badge.label}</AdminPill>
                            </td>
                            <td>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {t.status === 'pending_review' && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleReviewTenant(t.id, 'approve')}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#173C35] text-white text-xs font-semibold hover:bg-[#1f4f46]"
                                    >
                                      Setujui
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setNoteModal({ tenant: t, action: 'reject', note: '' })}
                                      className="px-2.5 py-1.5 rounded-lg border border-[#DC2626]/40 text-[#DC2626] text-xs font-semibold hover:bg-red-50"
                                    >
                                      Tolak
                                    </button>
                                  </>
                                )}
                                {t.status === 'active' && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setNoteModal({ tenant: t, action: 'suspend', note: '' })}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-[#52605A] text-xs font-semibold hover:bg-[#F5F7F4]"
                                  >
                                    <PauseCircle className="w-3.5 h-3.5" />
                                    <span>Tangguhkan</span>
                                  </button>
                                )}
                                {(t.status === 'suspended' || t.status === 'rejected') && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleReviewTenant(t.id, 'activate')}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#2E765D] text-white text-xs font-semibold hover:bg-[#245f4b]"
                                    >
                                      Aktifkan
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setDeleteTarget(t)}
                                      title="Hapus RT permanen"
                                      className="p-1.5 rounded-lg border border-[#DC2626]/30 text-[#DC2626] hover:bg-red-50"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <div className="px-4 pb-4">
                <PaginationBar
                  page={tenantPage}
                  totalPages={tenantTotalPages}
                  totalItems={tenantTotalItems}
                  pageSize={10}
                  itemLabel="lingkungan RT"
                  onPageChange={setTenantPage}
                />
              </div>
            </div>
          )}

          {tab === 'wa' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSaveSettings}
                className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5"
              >
                <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                  <div>
                    <h2 className="text-base font-bold text-[#173C35]">Konfigurasi Nomor Bot &amp; Admin</h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Format nomor Indonesia otomatis dinormalisasi (contoh: 0812xxxx atau 62812xxxx).
                    </p>
                  </div>
                  <AdminPill
                    tone={wa?.status === 'connected' ? 'success' : wa?.status === 'disconnected' ? 'neutral' : 'warning'}
                  >
                    {wa?.status === 'connected'
                      ? 'Terhubung'
                      : wa?.status === 'qr_ready'
                        ? 'Siap Scan QR'
                        : wa?.status === 'pairing_ready'
                          ? 'Kode Pairing Siap'
                          : wa?.status === 'connecting'
                            ? 'Menghubungkan...'
                            : 'Terputus'}
                  </AdminPill>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                      Nomor WhatsApp Admin (Penerima Notif Approval RT)
                    </label>
                    <input
                      type="tel"
                      value={adminPhone}
                      onChange={(e) => setAdminPhone(e.target.value)}
                      placeholder="Contoh: 081234567890"
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                      Nomor WhatsApp Bot (Untuk Tautan Pairing Code)
                    </label>
                    <input
                      type="tel"
                      value={botPhone}
                      onChange={(e) => setBotPhone(e.target.value)}
                      placeholder="Contoh: 085712345678"
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#173C35] text-white text-xs font-semibold hover:bg-[#1f4f46] disabled:opacity-60"
                  >
                    Simpan Nomor
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleConnect('qr')}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#2E765D] text-[#173C35] text-xs font-semibold hover:bg-[#E8F1EE] disabled:opacity-60"
                  >
                    <QrCode className="w-4 h-4" />
                    <span>Hubungkan via QR</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleConnect('pairing')}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#173C35] text-[#173C35] text-xs font-semibold hover:bg-[#E8F1EE] disabled:opacity-60"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>Buat Kode Pairing</span>
                  </button>
                </div>

                {wa?.status === 'connected' && (
                  <div className="pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleTestSend}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2E765D] text-white text-xs font-semibold hover:bg-[#245f4b]"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Tes Kirim Pesan ke Admin</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDisconnect}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DC2626]/40 text-[#DC2626] text-xs font-semibold hover:bg-red-50"
                    >
                      <PowerOff className="w-3.5 h-3.5" />
                      <span>Putuskan Sesi Bot</span>
                    </button>
                  </div>
                )}

                {wa?.lastError && <p className="text-xs text-[#DC2626] pt-1">{wa.lastError}</p>}

                <div className="rounded-xl bg-[#F5F7F4] border border-[#E2E8F0] p-4 space-y-1.5 text-xs text-[#52605A]">
                  <p className="font-bold text-[#173C35]">Panduan Cepat:</p>
                  <p>1. Isi Nomor WA Admin (HP pribadimu yang menerima notif) dan klik <strong>Simpan Nomor</strong>.</p>
                  <p>2. Tautkan HP nomor Bot lewat <strong>Hubungkan via QR</strong> atau isi Nomor WA Bot lalu klik <strong>Buat Kode Pairing</strong>.</p>
                  <p>3. Setiap ada RT mendaftar, bot kirim pesan ke Admin dengan tombol link 1-klik atau balas <strong>SETUJUI RT-XXXXXX</strong> / <strong>TOLAK RT-XXXXXX</strong>.</p>
                </div>
              </form>

              <div className="lg:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-6 flex flex-col items-center justify-center text-center min-h-[340px] space-y-4">
                {wa?.status === 'connected' ? (
                  <>
                    <div className="w-14 h-14 rounded-2xl bg-[#E8F1EE] text-[#2E765D] flex items-center justify-center">
                      <CheckCircle2 className="w-8 h-8" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#173C35]">Bot WhatsApp Aktif</h3>
                      <p className="text-xs text-[#64748B] mt-1">
                        Notifikasi persetujuan RT baru siap dikirim otomatis ke nomor Admin.
                      </p>
                    </div>
                  </>
                ) : wa?.qrCode ? (
                  <>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#2E765D]">
                      Scan QR Code dari WhatsApp Bot
                    </p>
                    <div className="p-4 rounded-2xl bg-white border border-[#E2E8F0]">
                      <QRCodeSVG value={wa.qrCode} size={210} />
                    </div>
                    <p className="text-xs text-[#64748B]">
                      Buka WhatsApp di HP Bot &rarr; <strong>Perangkat Tertaut</strong> &rarr; <strong>Tautkan Perangkat</strong>.
                    </p>
                  </>
                ) : wa?.pairingCode ? (
                  <>
                    <div className="w-12 h-12 rounded-2xl bg-[#E8F1EE] text-[#173C35] flex items-center justify-center">
                      <Smartphone className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-[#2E765D]">
                        Kode Pairing WhatsApp
                      </p>
                      <p className="mt-2 text-3xl font-extrabold tracking-[0.2em] text-[#173C35] tabular-nums bg-[#F5F7F4] px-5 py-3 rounded-xl border border-[#E2E8F0]">
                        {wa.pairingCode}
                      </p>
                    </div>
                    <p className="text-xs text-[#64748B]">
                      Di HP Bot: WhatsApp &rarr; <strong>Perangkat Tertaut</strong> &rarr; <strong>Tautkan dengan nomor telepon</strong> &rarr; masukkan kode di atas.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="w-12 h-12 rounded-2xl bg-[#F5F7F4] text-[#64748B] flex items-center justify-center">
                      <Bot className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-[#173C35]">Bot Belum Terhubung</h3>
                      <p className="text-xs text-[#64748B] mt-1">
                        Pilih <strong>Hubungkan via QR</strong> atau isi nomor bot lalu klik <strong>Buat Kode Pairing</strong>.
                      </p>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="p-5 border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#173C35]">Manajemen Pengguna Platform</h2>
                  <p className="text-xs text-[#64748B]">Kelola status aktif akun serta hak akses Super Admin.</p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Cari nama, email, no HP..."
                    className="w-full min-h-[40px] rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 text-xs focus:border-[#2E765D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="rukunin-table">
                  <thead>
                    <tr>
                      <th>Pengguna</th>
                      <th>No. HP</th>
                      <th className="text-right">RT Aktif</th>
                      <th>Status &amp; Hak</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedUsers.map((u) => {
                      const isSelf = u.id === currentUserId;
                      return (
                        <tr key={u.id}>
                          <td>
                            <p className="font-semibold text-[#173C35]">{u.fullName}</p>
                            <p className="text-xs text-[#64748B]">{u.email}</p>
                          </td>
                          <td className="text-xs tabular-nums">{u.phone || '-'}</td>
                          <td className="text-right tabular-nums text-xs font-semibold">{u.tenantCount}</td>
                          <td>
                            <div className="flex flex-wrap gap-1.5">
                              <AdminPill tone={u.isActive ? 'success' : 'danger'}>
                                {u.isActive ? 'Aktif' : 'Nonaktif'}
                              </AdminPill>
                              {u.isPlatformAdmin && <AdminPill tone="warning">Super Admin</AdminPill>}
                            </div>
                          </td>
                          <td>
                            {isSelf ? (
                              <span className="text-xs text-[#64748B] italic">Akun Anda saat ini</span>
                            ) : (
                              <div className="flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleToggleUser(u.id, { isPlatformAdmin: !u.isPlatformAdmin })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#173C35] hover:bg-[#F5F7F4]"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>{u.isPlatformAdmin ? 'Cabut Admin' : 'Jadikan Admin'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleUser(u.id, { isActive: !u.isActive })}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                                    u.isActive
                                      ? 'border-[#DC2626]/30 text-[#DC2626] hover:bg-red-50'
                                      : 'border-[#2E765D]/40 text-[#2E765D] hover:bg-[#E8F1EE]'
                                  }`}
                                >
                                  {u.isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                                  <span>{u.isActive ? 'Nonaktifkan' : 'Aktifkan'}</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-4 pb-4">
                <PaginationBar
                  page={userPage}
                  totalPages={userTotalPages}
                  totalItems={userTotalItems}
                  pageSize={10}
                  itemLabel="pengguna"
                  onPageChange={setUserPage}
                />
              </div>
            </div>
          )}

          {tab === 'android' && <PlatformAndroidAppTab />}

          {tab === 'logs' && (
            <div className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
              <div className="p-5 border-b border-[#E2E8F0]">
                <h2 className="text-base font-bold text-[#173C35]">Log Aktivitas Lintas-RT</h2>
                <p className="text-xs text-[#64748B]">50 aktivitas audit terbaru dari seluruh lingkungan RT di RuangRT.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="rukunin-table">
                  <thead>
                    <tr>
                      <th>Waktu</th>
                      <th>Lingkungan RT</th>
                      <th>Aktor</th>
                      <th>Aksi / Entitas</th>
                      <th>Catatan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logsList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center text-xs text-[#64748B] py-8">
                          Belum ada catatan audit.
                        </td>
                      </tr>
                    ) : (
                      pagedLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="text-xs whitespace-nowrap">{formatDateTimeId(log.createdAt)}</td>
                          <td className="text-xs font-semibold text-[#173C35]">{log.tenantName || '-'}</td>
                          <td className="text-xs">{log.actorName || '-'}</td>
                          <td className="text-xs font-mono-tabular">
                            {log.action} <span className="text-[#64748B]">({log.entityType})</span>
                          </td>
                          <td className="text-xs text-[#64748B]">{log.reason || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="px-4 pb-4">
                <PaginationBar
                  page={logPage}
                  totalPages={logTotalPages}
                  totalItems={logTotalItems}
                  pageSize={10}
                  itemLabel="catatan audit"
                  onPageChange={setLogPage}
                />
              </div>
            </div>
          )}
          </div>

          <footer className="pt-4 border-t border-[#DCE6E1] text-center text-xs text-[#52605A]">
            RuangRT · Developer By{' '}
            <a
              href="https://www.mihwalmaulana.my.id/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#2E765D] hover:text-[#173C35] underline underline-offset-4 transition-colors"
            >
              WalZetass-Kar
            </a>
          </footer>
        </main>
      </div>

      {/* Reject / Suspend Note Modal */}
      <Modal
        open={Boolean(noteModal)}
        title={noteModal?.action === 'reject' ? 'Tolak Pengajuan RT' : 'Tangguhkan Lingkungan RT'}
        onClose={() => setNoteModal(null)}
      >
        {noteModal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleReviewTenant(noteModal.tenant.id, noteModal.action, noteModal.note);
            }}
            className="space-y-4"
          >
            <p className="text-xs text-[#52605A]">
              Lingkungan: <strong className="text-[#173C35]">{noteModal.tenant.name}</strong> ({noteModal.tenant.tenantCode})
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                Alasan / Catatan (Opsional)
              </label>
              <textarea
                rows={3}
                value={noteModal.note}
                onChange={(e) =>
                  setNoteModal((prev) => (prev ? { ...prev, note: e.target.value } : null))
                }
                placeholder="Contoh: Data wilayah duplikat atau nomor pengurus tidak aktif..."
                className="w-full rounded-xl border border-[#E2E8F0] p-3 text-sm focus:border-[#2E765D] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNoteModal(null)}
                className="min-h-[40px] px-4 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#52605A]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-4 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold"
              >
                {noteModal.action === 'reject' ? 'Konfirmasi Tolak' : 'Konfirmasi Tangguhkan'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus RT Permanen?"
        description={`Lingkungan "${deleteTarget?.name ?? ''}" beserta seluruh data terkait akan dihapus permanen dari database.`}
        confirmLabel="Ya, Hapus Permanen"
        danger
        loading={busy}
        onConfirm={handleDeleteTenant}
        onCancel={() => setDeleteTarget(null)}
      />

      <SignatureModal open={signatureModalOpen} onClose={() => setSignatureModalOpen(false)} />

      <ConfirmDialog
        open={confirmLogoutOpen}
        title="Keluar dari Akun Super Admin?"
        description="Anda akan keluar dari panel Super Admin RuangRT dan perlu masuk kembali untuk mengaksesnya."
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
