import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Radio,
  Search,
  ShieldCheck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  fetchLoginDirectoryMembers,
  fetchLoginDirectoryTenants,
  loginLocalDemo,
  registerWithEmail,
  signInByMember,
  signInWithEmail,
  type LoginDirectoryMember,
  type LoginDirectoryTenant,
} from '../lib/firebase.ts';
import { RukuninLogo } from './RukuninLogo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { GreenBotanicalBackdrop } from './UIPrimitives.tsx';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
  initialInviteCode?: string | null;
  onNavigateHome: () => void;
}

const AUTH_HIGHLIGHTS = [
  {
    icon: Wallet,
    title: 'Kas & Iuran Transparan',
    desc: 'Pembukuan kas lingkungan rapi, verifikasi bukti bayar cepat.',
  },
  {
    icon: Radio,
    title: 'RuangRT Siaga Real-time',
    desc: 'Walkie-Talkie PTT, SOS darurat, radar lokasi, & chat grup RT.',
  },
  {
    icon: CalendarClock,
    title: 'Jadwal Ronda & Peta Rumah',
    desc: 'Pantau giliran piket malam dan titik lokasi rumah warga per RT.',
  },
];

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  initialInviteCode,
  onNavigateHome,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [loginMethod, setLoginMethod] = useState<'member' | 'email'>('member');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Member directory login state (Pilih RT -> Pilih Nama -> Password)
  const [tenants, setTenants] = useState<LoginDirectoryTenant[]>([]);
  const [loadingTenants, setLoadingTenants] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [members, setMembers] = useState<LoginDirectoryMember[]>([]);
  const [memberTotal, setMemberTotal] = useState(0);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [selectedMember, setSelectedMember] = useState<LoginDirectoryMember | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const memberBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode]);

  // Close member dropdown when clicking outside
  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (memberBoxRef.current && !memberBoxRef.current.contains(ev.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Load active RT directory once when entering login member mode
  useEffect(() => {
    if (mode !== 'login' || loginMethod !== 'member' || tenants.length > 0) return;
    let active = true;
    setLoadingTenants(true);
    fetchLoginDirectoryTenants()
      .then((list) => {
        if (!active) return;
        setTenants(list);
        if (list.length === 1) {
          setSelectedTenantId(list[0].id);
        } else if (list.length === 0) {
          setLoginMethod('email');
        }
      })
      .catch(() => {
        if (active) setLoginMethod('email');
      })
      .finally(() => {
        if (active) setLoadingTenants(false);
      });
    return () => {
      active = false;
    };
  }, [mode, loginMethod, tenants.length]);

  // Load/search members for selected RT with light debounce
  useEffect(() => {
    if (mode !== 'login' || loginMethod !== 'member' || !selectedTenantId) {
      setMembers([]);
      setMemberTotal(0);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setLoadingMembers(true);
      fetchLoginDirectoryMembers(selectedTenantId, memberQuery)
        .then((res) => {
          if (!active) return;
          setMembers(res.members);
          setMemberTotal(res.total);
        })
        .catch(() => {
          if (active) {
            setMembers([]);
            setMemberTotal(0);
          }
        })
        .finally(() => {
          if (active) setLoadingMembers(false);
        });
    }, 150);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mode, loginMethod, selectedTenantId, memberQuery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'login' && loginMethod === 'member') {
      if (!selectedTenantId) {
        setError('Silakan pilih lingkungan RT terlebih dahulu.');
        return;
      }
      if (!selectedMember) {
        setError('Silakan pilih nama warga Anda dari daftar.');
        return;
      }
      if (!password) {
        setError('Masukkan kata sandi Anda.');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        if (loginMethod === 'member' && selectedMember) {
          await signInByMember(selectedTenantId, selectedMember.userId, password);
        } else {
          await signInWithEmail(email.trim(), password);
        }
      } else {
        await registerWithEmail(email.trim(), password, fullName.trim());
      }
      onNavigateHome();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses autentikasi.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (role: 'rt_chair' | 'treasurer' | 'resident') => {
    setError(null);
    setBusy(true);
    try {
      await loginLocalDemo(role);
      onNavigateHome();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk mode demo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden bg-[#F2FAF6] dark:bg-[#071D16] text-[#202925] flex flex-col justify-between px-3.5 sm:px-6 py-2.5 sm:py-4 relative">
      {/* Subtle full-page decorative rings */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden opacity-55 dark:opacity-25"
      >
        <div className="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-[#D6F7E8]/60 blur-3xl" />
        <div className="absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-[#5EBE97]/20 blur-3xl" />
      </div>

      {/* Top Navigation Row */}
      <div className="relative z-10 w-full max-w-4xl mx-auto flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onNavigateHome}
          className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border border-[#DCE6E1] bg-white/90 hover:bg-white text-xs font-semibold text-[#173C35] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>Beranda</span>
        </button>
        <ThemeToggle />
      </div>

      {/* Centered Zero-Scroll Auth Shell */}
      <div className="relative z-10 w-full max-w-4xl mx-auto my-auto py-1">
        <div className="rukunin-page-enter rounded-2xl border border-[#CFEBD9] bg-white overflow-visible shadow-[0_14px_38px_-16px_rgba(7,29,22,0.2)] grid grid-cols-1 lg:grid-cols-12">
          {/* Left Showcase Panel (Desktop Only) */}
          <div className="hidden lg:flex lg:col-span-5 relative overflow-hidden rounded-l-2xl bg-[#173C35] bg-gradient-to-br from-[#173C35] via-[#1f4f45] to-[#2a6558] text-white p-6 flex-col justify-between">
            <GreenBotanicalBackdrop variant="auth" />
            <div className="relative z-10 space-y-3">
              <RukuninLogo variant="dark" />
              <div className="space-y-1.5 pt-1">
                <h2 className="text-xl font-bold tracking-tight leading-snug text-white">
                  {mode === 'login'
                    ? 'Kelola RT lebih rapi, cepat, dan transparan.'
                    : 'Bergabung dan wujudkan lingkungan lebih siaga.'}
                </h2>
                <p className="text-xs text-white/80 leading-relaxed">
                  Satu ruang kerja modern untuk pengurus RT, bendahara, dan seluruh warga.
                </p>
              </div>
            </div>

            <div className="relative z-10 space-y-2.5 pt-4">
              {AUTH_HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-2.5 rounded-xl border border-white/12 bg-white/[0.07] p-2.5 backdrop-blur-xs"
                  >
                    <span className="w-7 h-7 rounded-lg bg-white/14 flex items-center justify-center shrink-0 text-[#A7F3D0]">
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white leading-tight">{item.title}</p>
                      <p className="text-[11px] text-white/75 leading-snug mt-0.5">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Form Panel (Compact Zero-Scroll on Mobile & Desktop) */}
          <div className="lg:col-span-7 rukunin-card-feature rukunin-motif-community rounded-2xl lg:rounded-l-none p-4 sm:p-6 flex flex-col justify-between space-y-2.5 sm:space-y-3.5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2.5 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="lg:hidden shrink-0">
                    <RukuninLogo markOnly />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#173C35] leading-tight truncate">
                      {mode === 'login' ? 'Masuk ke RuangRT' : 'Buat Akun RuangRT'}
                    </h1>
                    <p className="text-[11px] sm:text-xs text-[#52605A] truncate">
                      {mode === 'login'
                        ? loginMethod === 'member'
                          ? 'Pilih lingkungan RT, nama Anda, lalu masukkan kata sandi'
                          : 'Gunakan email dan kata sandi akun Anda'
                        : 'Daftar sebagai pengurus RT atau warga baru'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Compact Login Method Toggle (Pilih RT & Nama vs Email) */}
              {mode === 'login' && (
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#EAF3EE] p-1 border border-[#D4E6DC]">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('member');
                      setError(null);
                    }}
                    className={`h-8 rounded-lg inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                      loginMethod === 'member'
                        ? 'bg-[#0E3B2E] text-white shadow-xs'
                        : 'text-[#335C4D] hover:text-[#0E3B2E]'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>Pilih RT &amp; Nama</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('email');
                      setError(null);
                    }}
                    className={`h-8 rounded-lg inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                      loginMethod === 'email'
                        ? 'bg-[#0E3B2E] text-white shadow-xs'
                        : 'text-[#335C4D] hover:text-[#0E3B2E]'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>Pakai Email</span>
                  </button>
                </div>
              )}

              {initialInviteCode && (
                <div className="rounded-lg border border-[#2E765D]/30 bg-[#E8F1EE] px-3 py-1.5 text-[11px] text-[#173C35] flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#2E765D] shrink-0" />
                  <span className="truncate">
                    Kode undangan: <strong className="tabular-nums">{initialInviteCode}</strong>
                  </span>
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 px-3 py-1.5 text-[11px] text-[#991B1B] leading-snug">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-2">
                {mode === 'register' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-[#202925] mb-0.5">
                      Nama Lengkap <span className="text-[#DC2626]">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Nama lengkap sesuai KTP"
                        className="w-full h-9 sm:h-10 pl-9 pr-3 rounded-xl border border-[#DCE6E1] bg-white text-xs sm:text-sm focus:outline-none focus:border-[#2E765D]"
                      />
                    </div>
                  </div>
                )}

                {mode === 'login' && loginMethod === 'member' ? (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#202925] mb-0.5">
                        Lingkungan RT <span className="text-[#DC2626]">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                          required
                          disabled={loadingTenants}
                          value={selectedTenantId}
                          onChange={(e) => {
                            setSelectedTenantId(e.target.value);
                            setSelectedMember(null);
                            setMemberQuery('');
                            setError(null);
                          }}
                          className="w-full h-9 sm:h-10 pl-9 pr-3 rounded-xl border border-[#DCE6E1] bg-white text-xs sm:text-sm text-[#1F2937] focus:outline-none focus:border-[#2E765D]"
                        >
                          <option value="">
                            {loadingTenants ? 'Memuat daftar RT...' : '-- Pilih Lingkungan RT --'}
                          </option>
                          {tenants.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}{t.city ? ` · ${t.city}` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div ref={memberBoxRef} className="relative">
                      <label className="block text-[11px] font-semibold text-[#202925] mb-0.5">
                        Nama Warga <span className="text-[#DC2626]">*</span>
                      </label>
                      {selectedMember ? (
                        <div className="h-9 sm:h-10 px-3 rounded-xl border border-[#2E7D5B] bg-[#ECFDF5] flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <User className="w-3.5 h-3.5 text-[#0E3B2E] shrink-0" />
                            <span className="text-xs sm:text-sm font-semibold text-[#0E3B2E] truncate">
                              {selectedMember.fullName}
                            </span>
                            {selectedMember.houseCode && (
                              <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#174D38] border border-[#BDE5D2] shrink-0">
                                {selectedMember.houseCode}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMember(null);
                              setMemberQuery('');
                              setDropdownOpen(true);
                            }}
                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#2E7D5B] hover:text-[#0E3B2E] shrink-0 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Ganti</span>
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="relative">
                            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              disabled={!selectedTenantId}
                              value={memberQuery}
                              onFocus={() => setDropdownOpen(true)}
                              onChange={(e) => {
                                setMemberQuery(e.target.value);
                                setDropdownOpen(true);
                              }}
                              placeholder={
                                selectedTenantId
                                  ? 'Ketik nama Anda atau kode rumah (mis. Ahmad / IS-01)...'
                                  : 'Pilih lingkungan RT dulu'
                              }
                              className="w-full h-9 sm:h-10 pl-9 pr-3 rounded-xl border border-[#DCE6E1] bg-white text-xs sm:text-sm placeholder:text-[#475569]/75 focus:outline-none focus:border-[#2E765D] disabled:bg-[#F5F7F4]"
                            />
                          </div>

                          {dropdownOpen && selectedTenantId && (
                            <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 rounded-xl border border-[#CBE0D6] bg-white shadow-xl overflow-hidden">
                              <div className="max-h-40 overflow-y-auto divide-y divide-[#F1F5F9]">
                                {loadingMembers ? (
                                  <p className="px-3 py-2.5 text-xs text-[#64748B]">Mencari nama warga...</p>
                                ) : members.length === 0 ? (
                                  <p className="px-3 py-2.5 text-xs text-[#64748B]">
                                    Nama tidak ditemukan. Coba ketik sebagian nama atau kode rumah.
                                  </p>
                                ) : (
                                  members.map((m) => (
                                    <button
                                      key={m.userId}
                                      type="button"
                                      onClick={() => {
                                        setSelectedMember(m);
                                        setDropdownOpen(false);
                                        setError(null);
                                      }}
                                      className="w-full px-3 py-2 text-left hover:bg-[#ECFDF5] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                                    >
                                      <span className="text-xs font-semibold text-[#173C35] truncate">
                                        {m.fullName}
                                      </span>
                                      {m.houseCode && (
                                        <span className="rounded-md bg-[#F1F8F4] px-1.5 py-0.5 text-[10px] font-bold text-[#2E7D5B] border border-[#D4E6DC] shrink-0">
                                          {m.houseCode}
                                        </span>
                                      )}
                                    </button>
                                  ))
                                )}
                              </div>
                              {memberTotal > members.length && (
                                <div className="bg-[#F8FAF9] border-t border-[#E6EEEA] px-3 py-1.5 text-[10px] text-[#52655E]">
                                  Menampilkan {members.length} dari {memberTotal} warga — ketik nama untuk menyaring lebih cepat.
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="block text-[11px] font-semibold text-[#202925] mb-0.5">
                      Alamat Email <span className="text-[#DC2626]">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full h-9 sm:h-10 pl-9 pr-3 rounded-xl border border-[#DCE6E1] bg-white text-xs sm:text-sm focus:outline-none focus:border-[#2E765D]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-[#202925] mb-0.5">
                    Kata Sandi <span className="text-[#DC2626]">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'register'
                          ? 'Minimal 6 karakter'
                          : 'Masukkan kata sandi Anda'
                      }
                      className="w-full h-9 sm:h-10 pl-9 pr-9 rounded-xl border border-[#DCE6E1] bg-white text-xs sm:text-sm placeholder:text-[#475569]/75 focus:outline-none focus:border-[#2E765D]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7 inline-flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#173C35] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="rukunin-btn-primary w-full h-10 disabled:opacity-60 text-xs sm:text-sm"
                >
                  {busy ? 'Memproses...' : mode === 'login' ? 'Masuk ke RuangRT' : 'Daftar & Lanjutkan'}
                </button>

                <div className="text-center text-[11px] sm:text-xs text-[#52605A]">
                  <span>{mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}</span>{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'login' ? 'register' : 'login');
                      setError(null);
                    }}
                    className="inline-flex items-center px-1.5 py-0.5 rounded-md font-semibold text-[#2E765D] hover:text-[#173C35] hover:bg-[#EAF3EE] underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    {mode === 'login' ? 'Daftar' : 'Masuk'}
                  </button>
                </div>
              </form>
            </div>

            {/* Compact Demo Role Switcher (Read-Only, without Super Admin) */}
            <div className="pt-2 border-t border-[#E2EAE6]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#52605A] mb-1.5">
                Pratinjau Akun Demo (Hanya Baca / Read-Only)
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemo('rt_chair')}
                  className="rukunin-btn-outline h-8 sm:h-9 px-2 text-[11px] sm:text-xs whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#2E765D]" />
                  <span>Ketua RT</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemo('treasurer')}
                  className="rukunin-btn-outline h-8 sm:h-9 px-2 text-[11px] sm:text-xs whitespace-nowrap"
                >
                  <Wallet className="w-3.5 h-3.5 shrink-0 text-[#2E765D]" />
                  <span>Bendahara</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDemo('resident')}
                  className="rukunin-btn-outline h-8 sm:h-9 px-2 text-[11px] sm:text-xs whitespace-nowrap"
                >
                  <User className="w-3.5 h-3.5 shrink-0 text-[#2E765D]" />
                  <span>Warga</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <p className="relative z-10 text-center text-[11px] text-[#52605A] shrink-0">
        RuangRT · Developer By{' '}
        <a
          href="https://www.mihwalmaulana.my.id/"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-[#2E765D] hover:text-[#173C35] underline underline-offset-4 transition-colors"
        >
          WalZetass-Kar
        </a>
      </p>
    </div>
  );
};
