import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, ShieldCheck, User, Wallet } from 'lucide-react';
import { loginLocalDemo, registerWithEmail, signInWithEmail } from '../lib/firebase.ts';
import { RukuninLogo } from './RukuninLogo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
  initialInviteCode?: string | null;
  onNavigateHome: () => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  initialInviteCode,
  onNavigateHome,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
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

  const handleDemo = async (role: 'rt_chair' | 'treasurer' | 'resident' | 'super_admin') => {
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
    <div className="min-h-[100dvh] bg-[#F5F7F4] text-[#202925] flex flex-col justify-between px-4 py-3 sm:py-8">
      <div className="max-w-md w-full mx-auto my-auto sm:my-0 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3 sm:mb-6">
          <button
            type="button"
            onClick={onNavigateHome}
            className="min-h-[40px] inline-flex items-center gap-2 text-sm font-semibold text-[#173C35] hover:text-[#2E765D] transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Beranda</span>
          </button>
          <ThemeToggle />
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-7 space-y-3.5 sm:space-y-5 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <RukuninLogo markOnly />
            <div className="min-w-0 flex-1">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#173C35] leading-snug truncate">
                {mode === 'login' ? 'Masuk ke Rukunin' : 'Daftar Akun Rukunin'}
              </h1>
              <p className="text-xs text-[#52605A] leading-tight truncate">
                Portal Pengurus &amp; Warga RT/RW
              </p>
            </div>
          </div>

          {initialInviteCode && (
            <div className="rounded-lg bg-[#E8F1EE] px-3 py-2 text-xs text-[#173C35]">
              Kode undangan: <strong className="tabular-nums">{initialInviteCode}</strong>
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 px-3 py-2 text-xs text-[#991B1B] leading-snug">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama sesuai KTP"
                  className="w-full h-10 sm:h-11 px-3.5 rounded-lg border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:border-[#173C35]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">
                Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full h-10 sm:h-11 px-3.5 rounded-lg border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:border-[#173C35]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1">
                Kata Sandi
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full h-10 sm:h-11 pl-3.5 pr-10 rounded-lg border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:border-[#173C35]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-md text-[#64748B] hover:text-[#173C35]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <p className="text-[11px] leading-snug text-[#52605A]">
                Setelah daftar, Anda dapat membuat <strong>RT/RW baru</strong> atau gabung pakai kode undangan.
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-lg bg-[#173C35] hover:bg-[#1f4f46] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {busy ? 'Memproses...' : mode === 'login' ? 'Masuk ke Aplikasi' : 'Buat Akun Baru'}
            </button>
          </form>

          <p className="text-center text-xs text-[#52605A]">
            {mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError(null);
              }}
              className="font-bold text-[#2E765D] hover:underline py-0.5 px-1"
            >
              {mode === 'login' ? 'Daftar' : 'Masuk'}
            </button>
          </p>

          <div className="pt-3 sm:pt-4 border-t border-[#E2E8F0]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52605A] mb-2">
              Coba Akun Demo
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('rt_chair')}
                className="min-h-[40px] px-2.5 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] hover:bg-[#E8F1EE] text-xs font-semibold text-[#173C35] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Ketua RT</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('treasurer')}
                className="min-h-[40px] px-2.5 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] hover:bg-[#E8F1EE] text-xs font-semibold text-[#173C35] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>Bendahara</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('resident')}
                className="min-h-[40px] px-2.5 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] hover:bg-[#E8F1EE] text-xs font-semibold text-[#173C35] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <User className="w-3.5 h-3.5 shrink-0" />
                <span>Warga</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('super_admin')}
                className="min-h-[40px] px-2.5 rounded-lg border border-[#173C35]/30 bg-[#E8F1EE] hover:bg-[#d7e8e2] text-xs font-bold text-[#173C35] inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Super Admin</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <p className="hidden sm:block text-center text-xs text-[#52605A] mt-6">
        Rukunin · Sistem Administrasi &amp; Keamanan Lingkungan RT/RW
      </p>
    </div>
  );
};
