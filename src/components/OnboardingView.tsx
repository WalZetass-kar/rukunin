import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  KeyRound,
  LogOut,
  MapPin,
  Radio,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { apiJson, logOut } from '../lib/firebase.ts';
import { RukuninLogo } from './RukuninLogo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { ConfirmDialog } from './UIPrimitives.tsx';
import { HouseLocationPicker, type LatLngPoint } from './HouseLocationPicker.tsx';

interface OnboardingProps {
  user: {
    fullName: string;
    email: string;
  };
  pendingRequests: Array<{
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
  initialInviteCode?: string | null;
  onWorkspaceReady: (tenantId?: string) => Promise<void>;
  onRefreshStatus?: () => Promise<void>;
  onOpenSuperAdmin?: () => void;
  onCancel?: () => void;
}

const DEFAULT_CAPABILITIES = [
  {
    icon: Wallet,
    title: '3 Buku Kas Terpisah',
    desc: 'Kas Kebersihan, Kas Keamanan, & Kas Sosial',
  },
  {
    icon: Receipt,
    title: 'Iuran & Tagihan Warga',
    desc: 'Tagihan rutin & verifikasi bukti bayar',
  },
  {
    icon: Users,
    title: 'Data Warga & Rumah',
    desc: 'Kartu Keluarga, rumah, dan kode undangan',
  },
  {
    icon: Radio,
    title: 'RuangRT Siaga',
    desc: 'Walkie-Talkie PTT, SOS darurat, & chat RT',
  },
];

export const OnboardingView: React.FC<OnboardingProps> = ({
  user,
  pendingRequests,
  pendingTenants = [],
  initialInviteCode,
  onWorkspaceReady,
  onRefreshStatus,
  onOpenSuperAdmin,
  onCancel,
}) => {
  const [mode, setMode] = useState<'create' | 'join'>(initialInviteCode ? 'join' : 'create');
  const [rtName, setRtName] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [setupDefaults, setSetupDefaults] = useState(true);

  const [inviteCode, setInviteCode] = useState(initialInviteCode ?? '');
  const [validatedInvite, setValidatedInvite] = useState<{
    tenantName: string;
    district: string | null;
    city: string | null;
    assignedRole: string;
  } | null>(null);
  const [joinName, setJoinName] = useState(user.fullName);
  const [joinPhone, setJoinPhone] = useState('');
  const [requestedHouseCode, setRequestedHouseCode] = useState('');
  const [requestedAddressDetail, setRequestedAddressDetail] = useState('');
  const [joinNote, setJoinNote] = useState('');
  const [joinLocation, setJoinLocation] = useState<LatLngPoint | null>(null);
  const [joinSuccess, setJoinSuccess] = useState(false);

  const [loading, setLoading] = useState(false);
  const [refreshingStatus, setRefreshingStatus] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    'create_tenant' | 'create_demo' | 'submit_join' | 'logout' | null
  >(null);

  const handleRequestCreateTenant = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirmAction('create_tenant');
  };

  const handleRequestSubmitJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setConfirmAction('submit_join');
  };

  const handleValidateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiJson<{
        invitation: { tenantName: string; district: string | null; city: string | null; assignedRole: string };
      }>('/api/v1/invitations/validate', {
        method: 'POST',
        body: JSON.stringify({ code: inviteCode }),
      });
      setValidatedInvite(res.invitation);
    } catch (err) {
      setValidatedInvite(null);
      setError(err instanceof Error ? err.message : 'Kode undangan tidak valid.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshPending = async () => {
    if (!onRefreshStatus || refreshingStatus) return;
    setRefreshingStatus(true);
    setError(null);
    try {
      await onRefreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memeriksa status persetujuan.');
    } finally {
      setRefreshingStatus(false);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction) return;
    setError(null);
    setLoading(true);
    try {
      if (confirmAction === 'logout') {
        await logOut();
        setConfirmAction(null);
        return;
      }
      if (confirmAction === 'create_tenant') {
        const res = await apiJson<{ tenant: { id: string } }>('/api/v1/tenants', {
          method: 'POST',
          body: JSON.stringify({
            name: rtName,
            address,
            district,
            city,
            creatorPhone: phone,
            setupDefaults,
          }),
        });
        setConfirmAction(null);
        await onWorkspaceReady(res.tenant.id);
      } else if (confirmAction === 'create_demo') {
        const res = await apiJson<{ tenant: { id: string } }>('/api/v1/tenants/demo', {
          method: 'POST',
        });
        setConfirmAction(null);
        await onWorkspaceReady(res.tenant.id);
      } else if (confirmAction === 'submit_join') {
        await apiJson('/api/v1/join-requests', {
          method: 'POST',
          body: JSON.stringify({
            code: inviteCode,
            fullName: joinName,
            phone: joinPhone,
            requestedHouseCode,
            requestedAddressDetail,
            note: joinNote,
            latitude: joinLocation?.latitude ?? null,
            longitude: joinLocation?.longitude ?? null,
          }),
        });
        setConfirmAction(null);
        setJoinSuccess(true);
        await onWorkspaceReady();
      }
    } catch (err) {
      setConfirmAction(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal memproses permintaan Anda.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#F5F7F4] text-[#202925]">
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-[#DCE5E0] shadow-[0_1px_2px_rgba(15,41,36,0.03)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="shrink-0">
            <RukuninLogo variant="light" />
          </div>
          <div className="flex items-center gap-2 sm:gap-2.5 text-sm shrink-0">
            <span className="hidden lg:inline text-xs text-[#64748B] truncate max-w-[200px]">
              {user.email}
            </span>
            <ThemeToggle />
            {onOpenSuperAdmin && (
              <button
                type="button"
                onClick={onOpenSuperAdmin}
                className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#173C35] text-white hover:bg-[#1f4f46] text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Panel Super Admin</span>
              </button>
            )}
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="hidden md:inline-flex min-h-[38px] items-center px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[#1F2937] hover:bg-[#F5F7F4] text-xs font-medium whitespace-nowrap shrink-0"
              >
                Kembali ke Workspace
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmAction('logout')}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#DC2626] hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
        {(onOpenSuperAdmin || onCancel) && (
          <div className="md:hidden border-t border-[#E6EEEA] bg-[#F7FAF8]/95 px-4 py-2 flex flex-wrap items-center gap-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 min-w-[140px] min-h-[38px] inline-flex items-center justify-center px-3 py-1.5 rounded-lg border border-[#DCE5E0] bg-white text-[#1F2937] hover:bg-[#F5F7F4] text-xs font-semibold whitespace-nowrap"
              >
                Kembali ke Workspace
              </button>
            )}
            {onOpenSuperAdmin && (
              <button
                type="button"
                onClick={onOpenSuperAdmin}
                className="flex-1 min-w-[140px] min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#173C35] text-white hover:bg-[#1f4f46] text-xs font-semibold whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Panel Super Admin</span>
              </button>
            )}
          </div>
        )}
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-wider text-[#2E765D]">
            Pendaftaran &amp; Akses Lingkungan
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#173C35] tracking-tight">
            Selamat datang, {user.fullName}
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            Pilih jalur masuk sesuai peran Anda: daftarkan lingkungan RT/RW baru sebagai Ketua RT, atau gabung sebagai warga menggunakan kode undangan.
          </p>
        </div>

        {pendingTenants.length > 0 && (
          <div className="rounded-2xl border border-[#2E765D]/40 bg-[#E8F1EE] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="text-sm font-bold text-[#173C35]">
                Status Pengajuan Lingkungan RT Baru
              </h2>
              <div className="space-y-1">
                {pendingTenants.map((pt) => (
                  <p key={pt.tenantId} className="text-sm text-[#475569]">
                    <span className="font-semibold text-[#202925]">{pt.tenantName}</span> ({pt.tenantCode})
                    <span className={`ml-2 text-xs font-bold ${pt.status === 'rejected' ? 'text-[#DC2626]' : 'text-[#B45309]'}`}>
                      {pt.status === 'rejected' ? 'Ditolak Super Admin' : 'Menunggu Persetujuan Super Admin'}
                    </span>
                  </p>
                ))}
              </div>
            </div>
            {onRefreshStatus && (
              <button
                type="button"
                disabled={refreshingStatus}
                onClick={handleRefreshPending}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#173C35] hover:bg-[#F5F7F4] disabled:opacity-60 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                <span>{refreshingStatus ? 'Memeriksa...' : 'Cek Status Persetujuan'}</span>
              </button>
            )}
          </div>
        )}

        {pendingRequests.length > 0 && (
          <div className="rounded-2xl border border-[#F59E0B]/40 bg-amber-50/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <h2 className="text-sm font-bold text-[#173C35]">
                Permintaan Bergabung Menunggu Persetujuan
              </h2>
              <div className="space-y-1">
                {pendingRequests.map((req) => (
                  <p key={req.id} className="text-sm text-[#475569]">
                    <span className="font-semibold text-[#202925]">{req.tenantName}</span>
                    {req.requestedHouseCode ? ` · Rumah ${req.requestedHouseCode}` : ''}
                    <span className="ml-2 text-xs font-semibold text-[#B45309]">
                      (Menunggu verifikasi Ketua RT)
                    </span>
                  </p>
                ))}
              </div>
            </div>
            {onRefreshStatus && (
              <button
                type="button"
                disabled={refreshingStatus}
                onClick={handleRefreshPending}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#173C35] hover:bg-[#F5F7F4] disabled:opacity-60 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                <span>{refreshingStatus ? 'Memeriksa...' : 'Cek Status Persetujuan'}</span>
              </button>
            )}
          </div>
        )}

        {/* 2-Card Role Path Selector */}
        <div className="rukunin-stagger-item rukunin-stagger-1 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError(null);
            }}
            className={`rukunin-card-interactive rukunin-card-feature rukunin-motif-community text-left rounded-2xl border p-4 sm:p-5 flex items-start gap-4 cursor-pointer ${
              mode === 'create'
                ? 'border-[#173C35] bg-[#E8F1EE]/70 ring-1 ring-[#173C35]/20'
                : 'bg-white'
            }`}
          >
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                mode === 'create' ? 'bg-[#173C35] text-white' : 'bg-[#E8F1EE] text-[#173C35]'
              }`}
            >
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#173C35]">Daftarkan RT / RW Baru</p>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#173C35]/10 text-[#173C35] shrink-0 whitespace-nowrap">
                  Pengurus
                </span>
              </div>
              <p className="mt-1 text-xs text-[#52605A]">
                Untuk Ketua RT, Bendahara, atau Pengurus yang ingin mengelola kas, iuran, &amp; warga.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError(null);
            }}
            className={`rukunin-card-interactive rukunin-card-feature rukunin-motif-siaga text-left rounded-2xl border p-4 sm:p-5 flex items-start gap-4 cursor-pointer ${
              mode === 'join'
                ? 'border-[#173C35] bg-[#E8F1EE]/70 ring-1 ring-[#173C35]/20'
                : 'bg-white'
            }`}
          >
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                mode === 'join' ? 'bg-[#173C35] text-white' : 'bg-[#E8F1EE] text-[#173C35]'
              }`}
            >
              <KeyRound className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-[#173C35]">Gabung via Kode Undangan</p>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#2E765D]/15 text-[#2E765D] shrink-0 whitespace-nowrap">
                  Warga
                </span>
              </div>
              <p className="mt-1 text-xs text-[#52605A]">
                Untuk warga yang sudah menerima kode atau tautan undangan resmi dari pengurus RT.
              </p>
            </div>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 px-4 py-3 text-sm text-[#DC2626]">
            {error}
          </div>
        )}

        {mode === 'create' ? (
          <div className="rukunin-stagger-item rukunin-stagger-2 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleRequestCreateTenant}
              className="lg:col-span-8 rukunin-card-info rukunin-motif-grid rounded-2xl border bg-white p-5 sm:p-6 space-y-6"
            >
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <h2 className="text-base font-bold text-[#173C35]">Profil Lingkungan RT/RW Baru</h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Lengkapi data dasar wilayah agar portal pengurus dan kode undangan warga langsung aktif.
                  </p>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E765D] bg-[#E8F1EE] px-3 py-1 rounded-full shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Role: Ketua RT
                </span>
              </div>

              <div className="space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#2E765D]">
                  1. Identitas &amp; Alamat Wilayah
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                      Nama RT / RW *
                    </label>
                    <input
                      type="text"
                      required
                      value={rtName}
                      onChange={(e) => setRtName(e.target.value)}
                      placeholder="Contoh: RT 04 / RW 07 Kel. Sukamaju"
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                      Alamat Umum Lingkungan / Kompleks
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Contoh: Jl. Melati Raya Blok A-C"
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                      Kelurahan / Kecamatan
                    </label>
                    <input
                      type="text"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder="Contoh: Kec. Sukmajaya"
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                      Kota / Kabupaten
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Contoh: Kota Depok"
                      className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-2 border-t border-[#E2E8F0]">
                <p className="text-xs font-bold uppercase tracking-wider text-[#2E765D]">
                  2. Kontak Pengurus &amp; Konfigurasi Awal
                </p>
                <div>
                  <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                    Nomor HP / WhatsApp Pengurus
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full sm:max-w-xs min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                  />
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F5F7F4] p-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={setupDefaults}
                    onChange={(e) => setSetupDefaults(e.target.checked)}
                    className="mt-1 rounded border-[#E2E8F0] text-[#173C35] focus:ring-[#2E765D]"
                  />
                  <span>
                    <span className="block text-xs font-bold text-[#173C35]">
                      Siapkan akun kas awal &amp; iuran standar otomatis
                    </span>
                    <span className="block text-xs text-[#52605A] mt-0.5">
                      Otomatis membuat Kas Kebersihan, Kas Keamanan, Kas Sosial, dan kategori iuran bulanan agar langsung siap dipakai.
                    </span>
                  </span>
                </label>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#64748B]">
                  Anda dapat mengundang Bendahara, Sekretaris, &amp; Warga setelah lingkungan aktif.
                </p>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#173C35] text-white text-sm font-semibold hover:bg-[#1f4f46] transition-colors disabled:opacity-60 shrink-0"
                >
                  {loading ? 'Menyimpan...' : 'Buat Lingkungan RT'}
                </button>
              </div>
            </form>

            {/* Right Column: Preview + Secondary Demo */}
            <div className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#2E765D]">
                    Pratinjau Lingkungan
                  </p>
                  <h3 className="mt-1 text-base font-bold text-[#173C35] truncate">
                    {rtName.trim() || 'Nama RT / RW Anda'}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {[district.trim(), city.trim()].filter(Boolean).join(', ') || 'Kelurahan, Kota/Kabupaten'}
                    </span>
                  </p>
                </div>

                <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
                  <p className="text-xs font-semibold text-[#202925]">
                    Fitur yang langsung aktif:
                  </p>
                  {DEFAULT_CAPABILITIES.map((cap) => {
                    const CapIcon = cap.icon;
                    return (
                      <div key={cap.title} className="flex items-start gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-[#E8F1EE] text-[#173C35] flex items-center justify-center shrink-0">
                          <CapIcon className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#202925]">{cap.title}</p>
                          <p className="text-[11px] text-[#64748B]">{cap.desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[#173C35]">
                  <Building2 className="w-4 h-4 text-[#2E765D]" />
                  <span>Ingin Coba Simulasi Dulu?</span>
                </div>
                <p className="text-xs text-[#64748B]">
                  Buat workspace demo terisolasi (RT 05 Taman Harmoni) berisi contoh 8 rumah tangga, kas, tagihan, dan Siaga.
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setConfirmAction('create_demo')}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#2E765D] text-[#173C35] text-xs font-semibold hover:bg-[#E8F1EE] transition-colors disabled:opacity-60"
                >
                  {loading ? 'Menyiapkan...' : 'Buka Workspace Demo'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-3xl rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-5">
            {joinSuccess ? (
              <div className="py-6 text-center space-y-3">
                <CheckCircle2 className="w-11 h-11 text-[#2E765D] mx-auto" />
                <h2 className="text-base font-bold text-[#173C35]">Permintaan Bergabung Terkirim</h2>
                <p className="text-sm text-[#475569] max-w-md mx-auto">
                  Pengurus RT akan memeriksa kesesuaian data rumah Anda. Setelah disetujui, Anda dapat langsung melihat tagihan dan portal warga.
                </p>
                {onRefreshStatus && (
                  <button
                    type="button"
                    disabled={refreshingStatus}
                    onClick={handleRefreshPending}
                    className="mt-2 min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#173C35] hover:bg-[#F5F7F4]"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
                    <span>Cek Status Sekarang</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <form onSubmit={handleValidateInvite} className="space-y-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#2E765D]">
                      Langkah 1 · Validasi Kode Undangan
                    </p>
                    <h2 className="mt-1 text-base font-bold text-[#173C35]">
                      Masukkan Kode Undangan RT
                    </h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Masukkan kode undangan (contoh: RUKUN-XXXXXX) yang dibagikan oleh Ketua RT atau pengurus Anda.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      required
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      placeholder="Masukkan kode undangan..."
                      className="flex-1 min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-mono-tabular focus:border-[#2E765D] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="min-h-[42px] px-5 py-2 rounded-xl border border-[#173C35] text-[#173C35] text-sm font-semibold hover:bg-[#E8F1EE] whitespace-nowrap"
                    >
                      Periksa Kode
                    </button>
                  </div>
                </form>

                {validatedInvite && (
                  <form onSubmit={handleRequestSubmitJoin} className="pt-5 border-t border-[#E2E8F0] space-y-4">
                    <div className="rounded-xl border border-[#2E765D]/40 bg-[#E8F1EE] p-4 flex items-center gap-3">
                      <CheckCircle2 className="w-5 h-5 text-[#2E765D] shrink-0" />
                      <div>
                        <p className="text-sm font-bold text-[#173C35]">{validatedInvite.tenantName}</p>
                        <p className="text-xs text-[#52605A] mt-0.5">
                          {[validatedInvite.district, validatedInvite.city].filter(Boolean).join(', ') || 'Lingkungan RT Terdaftar'}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs font-bold uppercase tracking-wider text-[#2E765D]">
                      Langkah 2 · Data Warga &amp; Rumah
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#202925] mb-1.5">Nama Lengkap *</label>
                        <input
                          type="text"
                          required
                          value={joinName}
                          onChange={(e) => setJoinName(e.target.value)}
                          className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#202925] mb-1.5">Nomor HP / WhatsApp</label>
                        <input
                          type="tel"
                          value={joinPhone}
                          onChange={(e) => setJoinPhone(e.target.value)}
                          placeholder="0812xxxxxxxx"
                          className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#202925] mb-1.5">Nomor Rumah / Blok</label>
                        <input
                          type="text"
                          value={requestedHouseCode}
                          onChange={(e) => setRequestedHouseCode(e.target.value)}
                          placeholder="Contoh: Blok A-03"
                          className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#202925] mb-1.5">Alamat Lengkap Rumah (Jl. / Gang)</label>
                        <input
                          type="text"
                          value={requestedAddressDetail}
                          onChange={(e) => setRequestedAddressDetail(e.target.value)}
                          placeholder="Contoh: Jl. Kenanga III No. 5"
                          className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-[#202925] mb-1.5">Catatan Tambahan</label>
                        <input
                          type="text"
                          value={joinNote}
                          onChange={(e) => setJoinNote(e.target.value)}
                          placeholder="Kepala keluarga / anggota"
                          className="w-full min-h-[42px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm focus:border-[#2E765D] focus:outline-none"
                        />
                      </div>
                    </div>

                    <HouseLocationPicker
                      latitude={joinLocation?.latitude ?? null}
                      longitude={joinLocation?.longitude ?? null}
                      onChange={setJoinLocation}
                      title="Tandai Titik Lokasi Rumah Anda (Disarankan)"
                      helperText="Membantu Ketua/Pengurus RT mengetahui persis lokasi rumah Anda bila belum hafal."
                    />

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={loading}
                        className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#173C35] text-white text-sm font-semibold hover:bg-[#1f4f46]"
                      >
                        Kirim Permintaan Bergabung
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction === 'create_tenant'
            ? 'Konfirmasi Buat Lingkungan RT?'
            : confirmAction === 'create_demo'
              ? 'Buka Workspace Demo?'
              : confirmAction === 'submit_join'
                ? 'Kirim Permintaan Bergabung?'
                : 'Keluar dari Akun?'
        }
        description={
          confirmAction === 'create_tenant'
            ? `Anda akan mendaftarkan lingkungan baru "${rtName}" dan ditetapkan sebagai Ketua RT pengelola.`
            : confirmAction === 'create_demo'
              ? 'Sistem akan menyiapkan lingkungan demo RT 05 / RW 03 Taman Harmoni khusus milik akun Anda beserta data simulasi lengkap.'
              : confirmAction === 'submit_join'
                ? `Permintaan bergabung ke ${validatedInvite?.tenantName ?? 'lingkungan RT'} atas nama ${joinName} akan dikirim untuk persetujuan Ketua RT.`
                : 'Anda akan keluar dari sesi RuangRT di perangkat ini.'
        }
        confirmLabel={confirmAction === 'logout' ? 'Ya, Keluar' : 'Ya, Lanjutkan'}
        danger={confirmAction === 'logout'}
        loading={loading}
        onConfirm={executeConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};
