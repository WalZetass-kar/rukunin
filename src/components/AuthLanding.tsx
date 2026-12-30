import React, { useEffect, useState } from 'react';
import { Menu, ShieldCheck, User, X } from 'lucide-react';
import { loginLocalDemo, registerWithEmail, signInWithEmail } from '../lib/firebase.ts';
import { HeroLandingBotanical } from './BotanicalOrnaments.tsx';
import { RukuninLogo } from './RukuninLogo.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import { WordRevealTitle, useLandingLenis } from './landing/MotionPrimitives.tsx';

const Modal = React.lazy(() => import('./UIPrimitives.tsx').then((m) => ({ default: m.Modal })));
const CommunityNewsSection = React.lazy(() =>
  import('./landing/CommunityNewsSection.tsx').then((m) => ({ default: m.CommunityNewsSection })),
);
const AndroidAppShowcaseBundle = React.lazy(() =>
  import('./landing/AndroidAppShowcase.tsx').then((m) => ({ default: m.AndroidAppShowcaseBundle })),
);
const TrustAndFaqSections = React.lazy(() =>
  import('./landing/TrustAndFaqSections.tsx').then((m) => ({ default: m.TrustAndFaqSections })),
);

const NAV_LINKS = [
  { href: '#kabar', label: 'Kabar Warga' },
  { href: '#aplikasi', label: 'Aplikasi Android' },
  { href: '#keamanan', label: 'Siaga & Keamanan' },
];

export const AuthLanding: React.FC<{
  initialInviteCode?: string | null;
  onOpenAuthPage?: (mode: 'login' | 'register') => void;
  onOpenNews?: (slug: string) => void;
}> = ({ initialInviteCode, onOpenAuthPage, onOpenNews }) => {
  const [authError, setAuthError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [emailAuthError, setEmailAuthError] = useState<string | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);

  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoBusy, setDemoBusy] = useState<'rt_chair' | 'resident' | null>(null);

  const lenisRef = useLandingLenis();

  // Pause Lenis background scroll while a modal dialog is open
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (emailModalOpen || demoModalOpen) {
      lenis.stop();
    } else {
      lenis.start();
    }
  }, [demoModalOpen, emailModalOpen, lenisRef]);

  const handleRootAnchorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const hash = anchor.getAttribute('href');
    if (!hash || hash === '#') return;
    const target = document.querySelector(hash);
    if (!target) return;
    e.preventDefault();
    setMobileNavOpen(false);
    setDemoModalOpen(false);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target as HTMLElement, { offset: -72 });
    } else {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openAuthModal = (mode: 'login' | 'register') => {
    setMobileNavOpen(false);
    if (onOpenAuthPage) {
      onOpenAuthPage(mode);
      return;
    }
    setEmailMode(mode);
    setEmailAuthError(null);
    setAuthError(null);
    setEmailModalOpen(true);
  };

  const handleDemoLogin = async (role: 'rt_chair' | 'resident') => {
    setAuthError(null);
    setDemoBusy(role);
    try {
      await loginLocalDemo(role);
      setDemoModalOpen(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal masuk ke sesi demo lokal.');
      setDemoModalOpen(false);
    } finally {
      setDemoBusy(null);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailBusy) return;
    setEmailAuthError(null);
    setEmailBusy(true);
    try {
      if (emailMode === 'register') {
        if (!fullName.trim()) {
          setEmailAuthError('Nama lengkap wajib diisi untuk pendaftaran.');
          setEmailBusy(false);
          return;
        }
        await registerWithEmail(email, password, fullName);
      } else {
        await signInWithEmail(email, password);
      }
      setEmailModalOpen(false);
    } catch (err) {
      setEmailAuthError(err instanceof Error ? err.message : 'Autentikasi email gagal.');
    } finally {
      setEmailBusy(false);
    }
  };

  return (
      <div
        onClick={handleRootAnchorClick}
        className="min-h-[100svh] w-full overflow-x-clip bg-[#F5F7F4] text-[#202925] flex flex-col"
      >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-[#173C35] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Lewati ke konten utama
      </a>

      {/* 1. Simple Responsive Navbar (clean ground with subtle hairline on scroll) */}
      <header className="sticky top-0 z-30 bg-[#F4F7F4]/95 backdrop-blur-sm border-b border-[#DCE5E0]/70">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6">
          <a href="#top" className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E765D]/40 rounded-md">
            <RukuninLogo variant="light" />
          </a>

          <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-7 text-[15px] font-medium text-[#202925]">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="hover:text-[#173C35] hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E765D]/40 rounded px-1 py-0.5 whitespace-nowrap"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="hidden sm:inline-flex rukunin-btn-primary min-h-[42px] px-5 py-2 text-sm whitespace-nowrap"
            >
              Masuk Aplikasi
            </button>

            <button
              type="button"
              aria-expanded={mobileNavOpen}
              aria-controls={mobileNavOpen ? 'mobile-landing-nav' : undefined}
              aria-label={mobileNavOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg bg-white text-[#173C35] hover:bg-[#EAEFEA]"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <nav
            id="mobile-landing-nav"
            aria-label="Navigasi mobile"
            className="md:hidden bg-white px-5 py-4 space-y-2"
          >
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileNavOpen(false)}
                className="block rounded-lg px-3 py-2.5 text-base font-medium text-[#202925] hover:bg-[#F5F7F4]"
              >
                {link.label}
              </a>
            ))}
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="w-full min-h-[44px] rounded-lg bg-[#173C35] text-white text-sm font-semibold"
              >
                Masuk Aplikasi
              </button>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {/* 2. Hero Section: Rich Editorial Masthead over Neighborhood Background + Botanical Corak */}
        <section
          id="top"
          className="relative scroll-mt-20 overflow-hidden bg-[#173C35] text-white"
        >
          <picture>
            <source
              media="(max-width: 767px)"
              srcSet="/assets/hero-neighborhood-mobile.webp"
              type="image/webp"
            />
            <source srcSet="/assets/hero-neighborhood.webp" type="image/webp" />
            <img
              src="/assets/hero-neighborhood.jpg"
              alt="Suasana lingkungan perumahan warga yang asri"
              width={1200}
              height={675}
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover object-center scale-[1.01]"
            />
          </picture>
          <div
            className="absolute inset-0 bg-gradient-to-b from-[#13332C]/82 via-[#173C35]/78 to-[#122E28]/88"
            aria-hidden="true"
          />

          {/* Premium Botanical Line Art Framing Overlay */}
          <HeroLandingBotanical />

          <div className="relative z-10 max-w-4xl mx-auto px-5 sm:px-8 py-16 sm:py-24 lg:py-28 text-center flex flex-col items-center space-y-5 sm:space-y-6">
            <WordRevealTitle
              as="h1"
              immediate
              text="Lingkungan lebih rukun, kas transparan, dan warga selalu siaga."
              className="text-[clamp(1.9rem,4.6vw,3.6rem)] font-bold tracking-[-0.025em] text-white leading-[1.12] max-w-3xl"
            />

            <p className="text-sm sm:text-lg text-white/90 max-w-[56ch] leading-relaxed">
              Catat iuran dan buku kas RT secara terbuka, petakan rumah warga, atur jadwal ronda, hingga koordinasi darurat lewat Walkie-Talkie &amp; SOS dalam satu aplikasi.
            </p>

            {initialInviteCode && (
              <div className="rounded-xl bg-white/95 px-4 py-3 text-sm text-[#173C35] shadow-sm">
                Kode undangan terdeteksi:{' '}
                <span className="font-semibold tabular-nums">{initialInviteCode}</span>. Masuk atau
                daftar akun untuk bergabung ke lingkungan Anda.
              </div>
            )}

            {authError && (
              <div className="rounded-xl bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
                {authError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 pt-1 w-full sm:w-auto max-w-xs sm:max-w-none">
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="min-h-[46px] px-6 py-3 rounded-xl bg-white hover:bg-[#ECF5F0] text-[#173C35] text-sm font-bold shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 transition-colors text-center"
              >
                Mulai Kelola RT
              </button>
              <button
                type="button"
                onClick={() => (onOpenAuthPage ? onOpenAuthPage('login') : setDemoModalOpen(true))}
                className="min-h-[46px] px-6 py-3 rounded-xl border border-white/40 bg-white/12 hover:bg-white/22 text-white text-sm font-semibold backdrop-blur-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 transition-colors text-center"
              >
                Masuk / Coba Demo
              </button>
            </div>

            {/* Clean Capability Pills Strip */}
            <div className="pt-3 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 text-[11px] sm:text-xs font-medium text-white/90">
              {['Kas & Iuran Transparan', 'Walkie-Talkie & SOS', 'Jadwal Piket Ronda', 'Peta Rumah Warga'].map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/10 px-3 py-1 backdrop-blur-xs"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#6EE7B7] shrink-0" />
                  <span>{label}</span>
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Kabar & Kegiatan Warga */}
        <React.Suspense fallback={<div className="min-h-[320px]" aria-hidden="true" />}>
          <CommunityNewsSection onOpenNews={onOpenNews} />
        </React.Suspense>

        {/* 4. Unduh Aplikasi Android RuangRT */}
        <React.Suspense fallback={<div className="min-h-[420px]" aria-hidden="true" />}>
          <AndroidAppShowcaseBundle />
        </React.Suspense>

        {/* 5. RuangRT Siaga, Keamanan, FAQ & Footer */}
        <React.Suspense fallback={<div className="min-h-[420px]" aria-hidden="true" />}>
          <TrustAndFaqSections
            onOpenAuth={(mode) => openAuthModal(mode)}
            onOpenDemo={() => setDemoModalOpen(true)}
          />
        </React.Suspense>
      </main>

      {/* Auth Modal (Email & Password) */}
      {emailModalOpen && (
        <React.Suspense fallback={null}>
          <Modal
            open={emailModalOpen}
            title={emailMode === 'login' ? 'Masuk Aplikasi RuangRT' : 'Daftar Akun Pengurus / Warga'}
            subtitle="Gunakan akun email untuk mulai mengelola atau mengakses portal RT."
            onClose={() => setEmailModalOpen(false)}
          >
        <div className="space-y-4">
          {emailAuthError && (
            <div className="rounded-lg border border-[#DC2626]/30 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
              {emailAuthError}
            </div>
          )}

          <form onSubmit={handleEmailAuth} className="space-y-3">
            {emailMode === 'register' && (
              <div>
                <label htmlFor="auth-fullname" className="block text-xs font-medium text-[#202925] mb-1">
                  Nama Lengkap
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2E765D]/40"
                />
              </div>
            )}
            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-[#202925] mb-1">
                Alamat Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@contoh.com"
                className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2E765D]/40"
              />
            </div>
            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-[#202925] mb-1">
                Kata Sandi
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full min-h-[42px] rounded-lg border border-[#E2E8F0] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#2E765D]/40"
              />
            </div>
            <button
              type="submit"
              disabled={emailBusy}
              className="w-full min-h-[42px] rounded-lg bg-[#173C35] hover:bg-[#1f4f46] disabled:opacity-50 text-white text-sm font-semibold"
            >
              {emailBusy
                ? 'Memproses...'
                : emailMode === 'login'
                  ? 'Masuk ke RuangRT'
                  : 'Buat Akun'}
            </button>
          </form>

          <p className="text-center text-xs text-[#52605A]">
            {emailMode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
            <button
              type="button"
              onClick={() => {
                setEmailMode(emailMode === 'login' ? 'register' : 'login');
                setEmailAuthError(null);
              }}
              className="font-bold text-[#2E765D] hover:underline"
            >
              {emailMode === 'login' ? 'Daftar' : 'Masuk'}
            </button>
          </p>
        </div>
      </Modal>
        </React.Suspense>
      )}

      {/* Demo Role Chooser Modal */}
      {demoModalOpen && (
        <React.Suspense fallback={null}>
          <Modal
            open={demoModalOpen}
            title="Pilih Sesi Demo RuangRT"
            subtitle="Coba langsung aplikasi menggunakan lingkungan simulasi RT 05 / RW 03 Taman Harmoni."
            onClose={() => setDemoModalOpen(false)}
            maxWidth="max-w-lg"
          >
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => handleDemoLogin('rt_chair')}
            disabled={demoBusy !== null}
            className="w-full rounded-xl bg-[#F5F7F4] hover:bg-[#EAEFEA] p-4 text-left transition-colors disabled:opacity-60"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#173C35]">
                <ShieldCheck className="w-4 h-4 text-[#2E765D]" aria-hidden="true" />
                <span>{demoBusy === 'rt_chair' ? 'Menyiapkan sesi pengurus...' : 'Demo Pengurus RT'}</span>
              </span>
              <span className="text-[13px] font-semibold text-[#2E765D]">Ketua RT / Bendahara</span>
            </div>
            <p className="mt-1.5 text-sm text-[#3F4A45] leading-relaxed">
              Kelola daftar rumah tangga, terbitkan tagihan iuran, atur QRIS RT, verifikasi pembayaran,
              dan cetak laporan kas lingkungan.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleDemoLogin('resident')}
            disabled={demoBusy !== null}
            className="w-full rounded-xl bg-[#F5F7F4] hover:bg-[#EAEFEA] p-4 text-left transition-colors disabled:opacity-60"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#173C35]">
                <User className="w-4 h-4 text-[#2E765D]" aria-hidden="true" />
                <span>{demoBusy === 'resident' ? 'Menyiapkan portal warga...' : 'Demo Warga (Portal Warga)'}</span>
              </span>
              <span className="text-[13px] font-semibold text-[#3F4A45]">Role Warga</span>
            </div>
            <p className="mt-1.5 text-sm text-[#3F4A45] leading-relaxed">
              Lihat rincian tagihan rumah tangga sendiri, unggah bukti pembayaran QRIS/transfer, dan
              pantau total saldo kas lingkungan.
            </p>
          </button>

          <div className="pt-2 flex items-center justify-between gap-3 text-sm text-[#3F4A45]">
            <span>Hanya ingin melihat tampilan?</span>
            <a
              href="#kabar"
              onClick={() => setDemoModalOpen(false)}
              className="font-semibold text-[#173C35] underline underline-offset-4"
            >
              Lihat Kabar & Fitur
            </a>
          </div>
        </div>
      </Modal>
        </React.Suspense>
      )}
      </div>
  );
};
