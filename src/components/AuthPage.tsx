import React, { useState } from 'react';
import { ArrowLeft, ShieldCheck, User } from 'lucide-react';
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
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    <div className="min-h-screen bg-[#F5F7F4] text-[#202925] flex flex-col justify-between px-4 py-8">
      <div className="max-w-md w-full mx-auto">
        <div className="flex items-center justify-between gap-3 mb-6">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#173C35] hover:text-[#2E765D]"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Beranda
          </button>
          <ThemeToggle />
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <RukuninLogo />
            <div>
              <h1 className="text-xl font-bold text-[#173C35]">Rukunin</h1>
              <p className="text-xs text-[#52605A]">Portal Pengurus &amp; Warga RT/RW</p>
            </div>
          </div>

          {initialInviteCode && (
            <div className="rounded-lg bg-[#E8F1EE] px-4 py-3 text-xs text-[#173C35]">
              Kode undangan aktif: <strong className="tabular-nums">{initialInviteCode}</strong>
            </div>
          )}

          <div>
            <h2 className="text-base font-bold text-[#173C35]">
              {mode === 'login' ? 'Masuk ke Akun Anda' : 'Buat Akun Rukunin Baru'}
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {mode === 'login'
                ? 'Masukkan email dan kata sandi akun yang sudah terdaftar.'
                : 'Isi data singkat di bawah untuk membuat akun baru.'}
            </p>
          </div>

          {error && (
            <div className="rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 px-4 py-3 text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama sesuai KTP"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:border-[#173C35]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full h-11 px-3.5 rounded-lg border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:border-[#173C35]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202925] mb-1.5">
                Kata Sandi
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full h-11 px-3.5 rounded-lg border border-[#E2E8F0] bg-white text-sm focus:outline-none focus:border-[#173C35]"
              />
            </div>

            {mode === 'register' && (
              <div className="rounded-xl border border-[#E2E8F0] bg-[#E8F1EE] px-3.5 py-2.5 text-xs text-[#173C35]">
                Setelah akun selesai dibuat, Anda dapat langsung mendaftarkan <strong>RT/RW baru</strong> sebagai pengurus atau bergabung ke RT dengan kode undangan.
              </div>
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
              className="font-bold text-[#2E765D] hover:underline"
            >
              {mode === 'login' ? 'Daftar' : 'Masuk'}
            </button>
          </p>

          <div className="pt-4 border-t border-[#E2E8F0]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#52605A] mb-2.5">
              Coba Akun Demo
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('rt_chair')}
                className="py-2 px-2 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] hover:bg-[#E8F1EE] text-xs font-semibold text-[#173C35] inline-flex items-center justify-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Ketua RT
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('treasurer')}
                className="py-2 px-2 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] hover:bg-[#E8F1EE] text-xs font-semibold text-[#173C35]"
              >
                Bendahara
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('resident')}
                className="py-2 px-2 rounded-lg border border-[#E2E8F0] bg-[#F5F7F4] hover:bg-[#E8F1EE] text-xs font-semibold text-[#173C35] inline-flex items-center justify-center gap-1"
              >
                <User className="w-3.5 h-3.5" />
                Warga
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('super_admin')}
                className="py-2 px-2 rounded-lg border border-[#173C35]/30 bg-[#E8F1EE] hover:bg-[#d7e8e2] text-xs font-bold text-[#173C35] inline-flex items-center justify-center gap-1"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Super Admin
              </button>
            </div>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-[#52605A] mt-8">
        Rukunin · Sistem Administrasi &amp; Keamanan Lingkungan RT/RW
      </p>
    </div>
  );
};
