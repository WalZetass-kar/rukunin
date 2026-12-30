import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Download,
  QrCode,
  ShieldCheck,
  Smartphone,
  Tag,
  X,
} from 'lucide-react';
import { GreenBotanicalBackdrop } from '../UIPrimitives.tsx';

export interface AndroidMockupScreenItem {
  imageUrl: string;
  label: string;
  caption: string;
}

export const FALLBACK_MOCKUP_SCREENS: AndroidMockupScreenItem[] = [
  {
    imageUrl: '/assets/app-mockups/screen-1-peta.webp',
    label: 'Peta Rumah Warga',
    caption: 'Cari nama, NIK, atau blok dan lihat pin lokasi rumah per RT.',
  },
  {
    imageUrl: '/assets/app-mockups/screen-2-beranda.webp',
    label: 'Beranda & Kas RT',
    caption: 'Pantau kas lingkungan, pemasukan, pengeluaran, dan menu cepat.',
  },
  {
    imageUrl: '/assets/app-mockups/screen-3-siaga.webp',
    label: 'RuangRT Siaga',
    caption: 'Walkie-Talkie Push-to-Talk dan tombol SOS darurat real-time.',
  },
];

export interface PublicAndroidAppInfo {
  appName: string;
  versionName: string;
  versionCode: number;
  minAndroidVersion: string;
  releaseNotes: string;
  hasApk: boolean;
  sourceType: 'uploaded_apk' | 'external_url' | 'none';
  apkOriginalName: string | null;
  apkSizeBytes: number | null;
  apkSha256: string | null;
  apkUploadedAt: string | null;
  downloadCount: number;
  downloadUrl: string | null;
  absoluteDownloadUrl: string | null;
  mockupScreens?: AndroidMockupScreenItem[];
  popup: {
    enabled: boolean;
    badge: string;
    title: string;
    message: string;
    ctaLabel: string;
    secondaryLabel: string;
    delaySeconds: number;
    position: 'modal' | 'bottom_right';
    showOnlyOnMobile: boolean;
  };
  updatedAt: string;
}

function formatApkSize(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function usePublicAndroidApp(): PublicAndroidAppInfo | null {
  const [app, setApp] = useState<PublicAndroidAppInfo | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/public/android-app', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.app) {
          setApp(data.app as PublicAndroidAppInfo);
        }
      })
      .catch(() => {
        // Silent fallback when offline
      });
    return () => {
      active = false;
    };
  }, []);

  return app;
}

const INSTALL_STEPS = [
  {
    step: '1',
    title: 'Unduh file APK resmi',
    desc: 'Tekan tombol unduh di atas atau pindai kode QR langsung dari kamera HP Android Anda.',
  },
  {
    step: '2',
    title: 'Izinkan pemasangan aplikasi',
    desc: 'Buka file yang selesai diunduh lalu aktifkan izin "Instal dari sumber ini" jika diminta sistem.',
  },
  {
    step: '3',
    title: 'Masuk dengan akun RuangRT',
    desc: 'Gunakan email & kata sandi yang sama untuk akses Walkie-Talkie Siaga, SOS, dan jadwal ronda.',
  },
];

interface PhoneMockupFrameProps {
  screen: AndroidMockupScreenItem;
  slotRole: 'left' | 'center' | 'right';
  isActive: boolean;
  onSelect: () => void;
}

const PhoneMockupFrame: React.FC<PhoneMockupFrameProps> = ({
  screen,
  slotRole,
  isActive,
  onSelect,
}) => {
  const isCenter = slotRole === 'center';
  const positionClasses = isCenter
    ? 'z-20 w-[138px] sm:w-[192px] lg:w-[208px] translate-y-0 rotate-0 scale-100'
    : slotRole === 'left'
      ? 'z-10 w-[104px] sm:w-[152px] lg:w-[166px] -mr-5 sm:-mr-6 translate-y-5 sm:translate-y-7 -rotate-6 opacity-90 hover:opacity-100 hover:-translate-y-1'
      : 'z-10 w-[104px] sm:w-[152px] lg:w-[166px] -ml-5 sm:-ml-6 translate-y-5 sm:translate-y-7 rotate-6 opacity-90 hover:opacity-100 hover:-translate-y-1';

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-label={`Lihat pratinjau ${screen.label}`}
      className={`group relative shrink-0 transition-all duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E765D] rounded-[24px] sm:rounded-[32px] ${positionClasses}`}
    >
      {/* Realistic Matte Android Phone Shell */}
      <div
        className={`relative rounded-[22px] sm:rounded-[30px] p-[5px] sm:p-[7px] bg-gradient-to-b from-[#2B3734] via-[#17211F] to-[#111917] transition-shadow duration-300 ${
          isActive
            ? 'ring-2 ring-[#2E765D]/45 shadow-[0_24px_50px_-14px_rgba(16,44,38,0.45)]'
            : 'ring-1 ring-black/20 shadow-[0_16px_32px_-12px_rgba(16,44,38,0.3)]'
        }`}
      >
        {/* Subtle side hardware volume/power accents */}
        <span
          aria-hidden="true"
          className="hidden sm:block absolute -right-[2px] top-16 h-8 w-[2px] rounded-r bg-[#364742]"
        />
        <span
          aria-hidden="true"
          className="hidden sm:block absolute -right-[2px] top-28 h-12 w-[2px] rounded-r bg-[#364742]"
        />

        {/* Inner Screen Viewport */}
        <div className="relative overflow-hidden rounded-[17px] sm:rounded-[23px] bg-[#F5F7F4] aspect-[9/19.4]">
          {/* Punch-hole camera */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 sm:top-2 left-1/2 -translate-x-1/2 z-10 h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-[#111917]/85 ring-1 ring-white/15"
          />
          <img
            src={screen.imageUrl}
            alt={`Tampilan aplikasi Android RuangRT — ${screen.label}`}
            width={540}
            height={1209}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover object-top select-none"
          />
        </div>
      </div>

      {/* Subtle Label Pill under Center Phone */}
      {isCenter && (
        <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-[#173C35] text-white px-2.5 py-0.5 text-[10px] sm:text-[11px] font-semibold shadow-xs max-w-full truncate">
          <Smartphone className="w-3 h-3 text-[#A7F3D0] shrink-0" />
          <span className="truncate">{screen.label}</span>
        </span>
      )}
    </button>
  );
};

export const AndroidAppSection: React.FC<{ app: PublicAndroidAppInfo | null }> = ({ app }) => {
  const screens: AndroidMockupScreenItem[] =
    app?.mockupScreens && app.mockupScreens.length === 3
      ? app.mockupScreens
      : FALLBACK_MOCKUP_SCREENS;

  // Center phone starts at index 1 (Beranda & Kas RT)
  const [focusedIndex, setFocusedIndex] = useState<number>(1);

  const leftIndex = (focusedIndex + 2) % 3;
  const centerIndex = focusedIndex;
  const rightIndex = (focusedIndex + 1) % 3;
  const activeScreen = screens[centerIndex] ?? FALLBACK_MOCKUP_SCREENS[1];

  const sizeLabel = formatApkSize(app?.apkSizeBytes);
  const qrValue =
    app?.absoluteDownloadUrl ||
    (app?.downloadUrl && typeof window !== 'undefined'
      ? `${window.location.origin}${app.downloadUrl}`
      : null);

  return (
    <section
      id="aplikasi"
      aria-labelledby="android-app-heading"
      className="scroll-mt-20 py-14 sm:py-16 lg:py-24 bg-[#F2F6F3] dark:bg-[#172220] border-y border-[#DCE6E1] dark:border-[#243632] overflow-x-clip"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-6">
        {/* Main 2-Column Showcase: Left = Download Info, Right = 3-Phone Side-by-Side Mockup */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
          {/* Left: Dark Green Botanical Release & Download Card */}
          <div className="lg:col-span-5 min-w-0 relative overflow-hidden rounded-2xl sm:rounded-3xl bg-[#173C35] bg-gradient-to-br from-[#173C35] via-[#1f4f45] to-[#286255] text-white p-5 sm:p-7 lg:p-8 flex flex-col justify-between shadow-[0_18px_40px_-18px_rgba(23,60,53,0.32)]">
            <GreenBotanicalBackdrop variant="showcase" />

            <div className="relative z-10 space-y-4">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#A7F3D0]/30 bg-white/10 px-3 py-1 text-xs font-semibold text-[#D1FAE5]">
                <Smartphone className="w-3.5 h-3.5 text-[#6EE7B7] shrink-0" />
                <span>{app?.appName || 'RuangRT Android'}</span>
                {app?.versionName && (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                    v{app.versionName}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <h2
                  id="android-app-heading"
                  className="text-2xl sm:text-[1.75rem] font-bold tracking-tight text-white leading-tight"
                >
                  Pasang Aplikasi RuangRT di Ponsel Android Anda.
                </h2>
                <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                  Kelola kas lingkungan, pantau peta rumah warga per RT, tekan-tahan Walkie-Talkie
                  Siaga, hingga kirim SOS darurat langsung dari genggaman.
                </p>
              </div>

              {app?.releaseNotes && (
                <div className="rounded-2xl border border-white/14 bg-white/[0.08] p-3.5 backdrop-blur-xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#A7F3D0] mb-1">
                    Pembaruan Versi {app.versionName}
                  </p>
                  <p className="text-xs text-white/90 leading-relaxed whitespace-pre-line break-words">
                    {app.releaseNotes}
                  </p>
                </div>
              )}
            </div>

            <div className="relative z-10 pt-5 mt-5 border-t border-white/15 space-y-4">
              <div className="flex flex-col gap-2.5">
                {app?.hasApk && app.downloadUrl ? (
                  <a
                    href={app.downloadUrl}
                    download
                    className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-white hover:bg-[#ECF5F0] text-[#173C35] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm transition-colors text-center"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Unduh Aplikasi Android (.APK)</span>
                  </a>
                ) : (
                  <div className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-white/25 bg-white/10 text-xs font-semibold text-white/90 inline-flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#A7F3D0] shrink-0" />
                    <span className="break-words">Paket APK terbaru sedang disiapkan oleh Super Admin</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-white/80">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span>{app?.minAndroidVersion || 'Android 8.0+'}</span>
                </span>
                {sizeLabel && <span className="tabular-nums">Ukuran: {sizeLabel}</span>}
                {typeof app?.downloadCount === 'number' && app.downloadCount > 0 && (
                  <span className="tabular-nums">Diunduh {app.downloadCount}x</span>
                )}
              </div>

              {app?.hasApk && qrValue && (
                <div className="rounded-2xl border border-white/15 bg-white/10 p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3 backdrop-blur-xs">
                  <div className="rounded-xl bg-white p-1.5 shrink-0">
                    <QRCodeSVG value={qrValue} size={64} bgColor="#FFFFFF" fgColor="#173C35" level="M" />
                  </div>
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                      <QrCode className="w-3.5 h-3.5 text-[#A7F3D0] shrink-0" />
                      <span>Buka dari Laptop? Scan QR Ini</span>
                    </p>
                    <p className="text-[11px] text-white/80 leading-relaxed mt-0.5 break-words">
                      Pindai pakai kamera HP Android untuk langsung mengunduh v{app.versionName}.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: 3-Phone Interactive Side-by-Side Mockup Showcase */}
          <div className="lg:col-span-7 min-w-0 relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[#D4E2DB] bg-white p-5 sm:p-7 lg:p-8 flex flex-col justify-between">
            {/* Soft radial backdrop glow behind phones */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-10 mx-auto h-64 w-64 sm:h-80 sm:w-80 rounded-full bg-[#DCEEE5]/70 blur-3xl"
            />

            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#2E765D]">
                  Pratinjau Aplikasi Android
                </p>
                <h3 className="text-base sm:text-lg font-bold text-[#173C35]">
                  3 Layar Utama RuangRT di HP
                </h3>
              </div>
              <span className="text-[11px] font-medium text-[#52605A]">
                Ketuk layar HP untuk menyorot
              </span>
            </div>

            {/* 3 Phones Trio (fits cleanly on 360px phones AND full desktop) */}
            <div className="relative z-10 my-auto py-3 sm:py-5 flex items-end justify-center overflow-hidden">
              <div className="inline-flex items-end justify-center max-w-full px-1">
                <PhoneMockupFrame
                  screen={screens[leftIndex]}
                  slotRole="left"
                  isActive={false}
                  onSelect={() => setFocusedIndex(leftIndex)}
                />
                <PhoneMockupFrame
                  screen={screens[centerIndex]}
                  slotRole="center"
                  isActive
                  onSelect={() => setFocusedIndex(centerIndex)}
                />
                <PhoneMockupFrame
                  screen={screens[rightIndex]}
                  slotRole="right"
                  isActive={false}
                  onSelect={() => setFocusedIndex(rightIndex)}
                />
              </div>
            </div>

            {/* Screen Selector Pills + Active Caption */}
            <div className="relative z-10 pt-4 mt-2 border-t border-[#E6EFEA] space-y-2.5 text-center">
              <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                {screens.map((item, idx) => {
                  const selected = idx === focusedIndex;
                  return (
                    <button
                      key={`${item.label}-${idx}`}
                      type="button"
                      onClick={() => setFocusedIndex(idx)}
                      className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                        selected
                          ? 'bg-[#173C35] text-white shadow-xs'
                          : 'bg-[#EEF4F0] text-[#4C655D] hover:bg-[#DFECE5] hover:text-[#173C35]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#52605A] max-w-md mx-auto leading-relaxed break-words">
                {activeScreen.caption}
              </p>
            </div>
          </div>
        </div>

        {/* Bottom 3-Step Install Guide Strip */}
        <div className="rounded-2xl sm:rounded-3xl border border-[#D4E2DB] bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#173C35]">
                Cara Cepat Instal di HP Android
              </h3>
              <p className="text-xs text-[#52605A]">Cukup 3 langkah, langsung siap digunakan.</p>
            </div>
            <span className="w-8 h-8 rounded-xl bg-[#E8F1EE] text-[#2E765D] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {INSTALL_STEPS.map((item) => (
              <li
                key={item.step}
                className="flex items-start gap-3 rounded-2xl border border-[#E5EEE9] bg-[#F8FBF9] p-3.5 min-w-0"
              >
                <span className="w-6 h-6 rounded-lg bg-[#173C35] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  {item.step}
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-[13px] font-bold text-[#173C35]">{item.title}</p>
                  <p className="text-xs text-[#52605A] leading-relaxed mt-0.5 break-words">{item.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};

const POPUP_DISMISS_STORAGE_KEY = 'ruangrt_android_popup_dismissed_v1';

export const AndroidInstallPopup: React.FC<{ app: PublicAndroidAppInfo | null }> = ({ app }) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!app || !app.popup.enabled) {
      setVisible(false);
      return;
    }

    if (typeof window === 'undefined') return;

    if (app.popup.showOnlyOnMobile) {
      const isMobileViewport = window.innerWidth < 768;
      const isAndroidUa = /android/i.test(navigator.userAgent || '');
      if (!isMobileViewport && !isAndroidUa) {
        setVisible(false);
        return;
      }
    }

    const dismissedStamp = window.sessionStorage.getItem(POPUP_DISMISS_STORAGE_KEY);
    if (dismissedStamp && dismissedStamp === app.updatedAt) {
      return;
    }

    const delayMs = Math.max(0, Math.min(30, app.popup.delaySeconds)) * 1000;
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [app]);

  useEffect(() => {
    if (!visible || app?.popup.position !== 'modal') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, app]);

  const handleDismiss = () => {
    setVisible(false);
    if (app && typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(POPUP_DISMISS_STORAGE_KEY, app.updatedAt);
      } catch {
        // ignore storage errors
      }
    }
  };

  if (!app || !app.popup.enabled) return null;

  const sizeLabel = formatApkSize(app.apkSizeBytes);
  const ctaHref = app.hasApk && app.downloadUrl ? app.downloadUrl : '#aplikasi';
  const isDirectDownload = Boolean(app.hasApk && app.downloadUrl);

  const cardBody = (
    <div className="w-full rounded-2xl border border-[#C6DBD0] bg-white shadow-[0_20px_50px_-16px_rgba(17,45,39,0.34)] overflow-hidden">
      <div className="bg-[#173C35] text-white px-4 py-3 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 text-[#A7F3D0]" />
          </span>
          <span className="text-xs font-bold text-[#D1FAE5] truncate">
            {app.popup.badge || 'Aplikasi Android Resmi'}
          </span>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Tutup pemberitahuan aplikasi Android"
          className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 inline-flex items-center justify-center text-white transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 sm:p-5 space-y-3.5">
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-bold text-[#173C35] leading-snug break-words">
            {app.popup.title}
          </h3>
          <p className="text-xs sm:text-[13px] text-[#52605A] leading-relaxed mt-1 break-words">
            {app.popup.message}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F1EE] text-[#173C35] px-2.5 py-0.5 tabular-nums">
            <Tag className="w-3 h-3 text-[#2E765D]" />
            v{app.versionName}
          </span>
          {sizeLabel && (
            <span className="rounded-full bg-[#F1F6F3] text-[#52605A] px-2.5 py-0.5 tabular-nums">
              {sizeLabel}
            </span>
          )}
          <span className="rounded-full bg-[#F1F6F3] text-[#52605A] px-2.5 py-0.5">
            {app.minAndroidVersion}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-0.5">
          <a
            href={ctaHref}
            download={isDirectDownload ? true : undefined}
            onClick={() => {
              if (!isDirectDownload) handleDismiss();
            }}
            className="flex-1 min-h-[40px] px-3.5 py-2 rounded-xl bg-[#173C35] hover:bg-[#1f4f46] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors text-center"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{app.popup.ctaLabel || 'Unduh Aplikasi (.APK)'}</span>
          </a>
          <button
            type="button"
            onClick={handleDismiss}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DCE6E1] hover:bg-[#F3F7F4] text-xs font-semibold text-[#52605A] transition-colors shrink-0 text-center"
          >
            {app.popup.secondaryLabel || 'Nanti Saja'}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <AnimatePresence>
      {visible &&
        (app.popup.position === 'modal' ? (
          <motion.div
            key="android-popup-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleDismiss}
            className="fixed inset-0 z-50 bg-[#0F2520]/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={app.popup.title}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[90dvh] overflow-y-auto"
            >
              {cardBody}
            </motion.div>
          </motion.div>
        ) : (
          <motion.div
            key="android-popup-floating"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="fixed z-40 bottom-3 inset-x-3 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[370px] max-w-[calc(100vw-1.5rem)] max-h-[85dvh] overflow-y-auto"
            role="region"
            aria-label={app.popup.title}
          >
            {cardBody}
          </motion.div>
        ))}
    </AnimatePresence>
  );
};
