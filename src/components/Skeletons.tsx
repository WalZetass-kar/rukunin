import React from 'react';
import { RukuninLogo } from './RukuninLogo.tsx';

interface BoneProps {
  className?: string;
  dark?: boolean;
}

/** Single shimmer bone primitive aligned with RuangRT forest/sage tones. */
export const Bone: React.FC<BoneProps> = ({ className = '', dark = false }) => (
  <div
    aria-hidden="true"
    className={`${dark ? 'skeleton-shimmer-dark' : 'skeleton-shimmer'} rounded-md ${className}`}
  />
);

/** Dashboard skeleton matching Clean Green Welcome Banner, neutral Siaga panel, 4 KPIs, cash accounts, and chart. */
export const DashboardSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Memuat ringkasan dashboard..." className="space-y-6">
    {/* Clean Green Welcome Hero Card Skeleton (no buttons inside) */}
    <div className="rounded-2xl bg-[#173C35] p-6 sm:p-7 space-y-2.5">
      <div className="flex items-center gap-2">
        <Bone dark className="h-3.5 w-36" />
        <Bone dark className="h-5 w-24 rounded-full" />
      </div>
      <Bone dark className="h-7 w-72 max-w-full" />
      <Bone dark className="h-3.5 w-96 max-w-full" />
    </div>

    {/* RuangRT Siaga Integrated Control Panel Skeleton (neutral card) */}
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <Bone className="h-3.5 w-28" />
          <Bone className="h-5 w-60 max-w-full" />
        </div>
        <Bone className="h-9 w-36 rounded-lg shrink-0" />
      </div>

      {/* 3-Column Metrics Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-4 border-y border-[#E2E8F0] py-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-1.5">
            <Bone className="h-3 w-20 max-w-full" />
            <Bone className="h-5 w-10" />
          </div>
        ))}
      </div>

      {/* Two Integrated Action Cards (Talkie & SOS) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="rounded-xl border border-white/15 bg-[#2E765D] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 flex-1 min-w-0">
            <Bone dark className="w-11 h-11 rounded-lg shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <Bone dark className="h-4 w-36 max-w-full" />
              <Bone dark className="h-3 w-48 max-w-full" />
            </div>
          </div>
          <Bone dark className="h-6 w-12 rounded-md shrink-0" />
        </div>
        <div className="rounded-xl border border-white/15 bg-[#DC2626]/80 p-4 flex items-center gap-3.5">
          <Bone dark className="w-11 h-11 rounded-lg shrink-0" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <Bone dark className="h-4 w-28 max-w-full" />
            <Bone dark className="h-3 w-44 max-w-full" />
          </div>
        </div>
      </div>
    </div>

    {/* 4 Primary KPIs */}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="rounded-xl bg-[#173C35] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <Bone dark className="h-3.5 w-28" />
          <Bone dark className="h-4 w-4 rounded" />
        </div>
        <Bone dark className="h-7 w-36" />
        <Bone dark className="h-3 w-24" />
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <Bone className="h-3.5 w-32" />
            <Bone className="h-4 w-4 rounded" />
          </div>
          <Bone className="h-7 w-36" />
          <Bone className="h-3 w-28" />
        </div>
      ))}
    </div>

    {/* Cash Accounts Strip */}
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
      <div className="flex items-center justify-between">
        <Bone className="h-4 w-44" />
        <Bone className="h-3.5 w-20" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded-lg border border-[#E2E8F0] p-4 space-y-2.5">
            <Bone className="h-3.5 w-32" />
            <Bone className="h-6 w-28" />
            <div className="flex justify-between pt-1">
              <Bone className="h-3 w-20" />
              <Bone className="h-3 w-20" />
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* Chart + Recent Transactions */}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5">
        <div className="space-y-1.5">
          <Bone className="h-4 w-44" />
          <Bone className="h-3 w-64 max-w-full" />
        </div>
        <div className="h-56 flex items-end justify-around gap-4 pt-6 border-b border-[#E2E8F0] pb-2">
          {[68, 82, 54, 90, 74].map((h, idx) => (
            <div key={idx} className="flex items-end gap-2 h-full">
              <div style={{ height: `${Math.max(28, h - 18)}%` }} className="w-6 sm:w-8 skeleton-shimmer rounded-t" />
              <div style={{ height: `${h}%` }} className="w-6 sm:w-8 skeleton-shimmer rounded-t" />
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-5 rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <Bone className="h-4 w-36" />
        <div className="divide-y divide-[#F1F5F9]">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="py-3 flex items-center justify-between gap-3">
              <div className="space-y-1.5 flex-1">
                <Bone className="h-3.5 w-48 max-w-full" />
                <Bone className="h-3 w-32" />
              </div>
              <div className="space-y-1.5 flex flex-col items-end">
                <Bone className="h-3.5 w-20" />
                <Bone className="h-3 w-16" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

/** Skeleton matching ResidentPortal Beranda layout (clean green welcome hero, 2 action buttons below, neutral Siaga card, Ronda card, 4 quick tiles, notices, kas card). */
export const ResidentPortalSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Memuat portal warga..." className="grid grid-cols-1 lg:grid-cols-12 gap-6">
    <div className="lg:col-span-7 space-y-5">
      {/* Clean Green Welcome Hero Card Skeleton (no button inside) */}
      <div className="rounded-2xl bg-[#173C35] p-6 sm:p-7 space-y-4">
        <div className="space-y-2">
          <Bone dark className="h-3.5 w-44" />
          <Bone dark className="h-6 w-56 max-w-full" />
          <Bone dark className="h-3.5 w-80 max-w-full" />
        </div>
        <div className="pt-4 border-t border-white/15 flex items-end justify-between gap-4">
          <div className="space-y-2">
            <Bone dark className="h-3 w-44" />
            <Bone dark className="h-8 w-40" />
          </div>
          <Bone dark className="h-6 w-28 rounded-full" />
        </div>
      </div>

      {/* Action Buttons Row Below Hero */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Bone className="h-11 w-full rounded-xl" />
        <Bone className="h-11 w-full rounded-xl" />
      </div>

      {/* Integrated RuangRT Siaga Card (Neutral white) */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 flex-1">
            <Bone className="h-3 w-40" />
            <Bone className="h-4 w-32" />
            <Bone className="h-3 w-64 max-w-full" />
          </div>
          <Bone className="h-8 w-24 rounded-lg shrink-0" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="min-h-[68px] rounded-xl border border-white/15 bg-[#2E765D] p-3.5 flex items-center gap-3">
            <Bone dark className="w-10 h-10 rounded-lg shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <Bone dark className="h-3.5 w-24 max-w-full" />
              <Bone dark className="h-3 w-20 max-w-full" />
            </div>
          </div>
          <div className="min-h-[68px] rounded-xl border border-white/15 bg-[#DC2626]/80 p-3.5 flex items-center gap-3">
            <Bone dark className="w-10 h-10 rounded-lg shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <Bone dark className="h-3.5 w-24 max-w-full" />
              <Bone dark className="h-3 w-20 max-w-full" />
            </div>
          </div>
        </div>
      </div>

      {/* Jadwal Ronda Card Skeleton */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 sm:p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 flex-1 min-w-0">
          <Bone className="w-10 h-10 rounded-xl shrink-0" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <Bone className="h-4 w-36" />
            <Bone className="h-3 w-64 max-w-full" />
          </div>
        </div>
        <Bone className="h-4 w-10 shrink-0" />
      </div>

      {/* Menu Cepat Warga (4 Quick Tiles) */}
      <div className="space-y-2.5">
        <Bone className="h-3.5 w-32" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-2.5">
              <Bone className="w-8 h-8 rounded-lg" />
              <Bone className="h-3.5 w-20" />
              <Bone className="h-3 w-16" />
            </div>
          ))}
        </div>
      </div>

      {/* Notices Card */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
        <Bone className="h-4 w-40" />
        {[1, 2].map((i) => (
          <div key={i} className="py-2.5 space-y-1.5 border-t border-[#F1F5F9]">
            <Bone className="h-3 w-28" />
            <Bone className="h-4 w-52" />
            <Bone className="h-3 w-full" />
          </div>
        ))}
      </div>
    </div>

    {/* Right Transparency Kas Card */}
    <div className="lg:col-span-5">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="space-y-1.5">
          <Bone className="h-4 w-48" />
          <Bone className="h-3 w-64 max-w-full" />
        </div>
        <div className="p-4 rounded-xl bg-[#F5F7F4] space-y-2">
          <Bone className="h-3 w-28" />
          <Bone className="h-7 w-40" />
          <div className="flex justify-between pt-1">
            <Bone className="h-3 w-24" />
            <Bone className="h-3 w-24" />
          </div>
        </div>
        <div className="space-y-3 pt-1">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex justify-between">
              <Bone className="h-3.5 w-32" />
              <Bone className="h-3.5 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

/** Reusable structured table skeleton matching rukunin-table views (Households, Invoices, Payments, Ledger). */
export const TablePageSkeleton: React.FC<{
  rows?: number;
  withSummaryCards?: boolean;
  label?: string;
}> = ({ rows = 6, withSummaryCards = false, label = 'Memuat daftar data...' }) => (
  <div role="status" aria-live="polite" aria-label={label} className="space-y-5">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-1.5">
        <Bone className="h-5 w-48" />
        <Bone className="h-3.5 w-72 max-w-full" />
      </div>
      <Bone className="h-10 w-36 rounded-lg shrink-0" />
    </div>

    {withSummaryCards && (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
            <Bone className="h-3 w-28" />
            <Bone className="h-6 w-32" />
          </div>
        ))}
      </div>
    )}

    <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
      {/* Structured Table Header (#EAF1EE) */}
      <div className="px-4 py-3 border-b border-[#CBD5E1] bg-[#EAF1EE] grid grid-cols-12 gap-3 items-center">
        <Bone className="col-span-4 sm:col-span-4 h-3.5 w-28" />
        <Bone className="hidden sm:block sm:col-span-3 h-3.5 w-24" />
        <Bone className="col-span-4 sm:col-span-2 h-3.5 w-20" />
        <Bone className="col-span-4 sm:col-span-3 h-3.5 w-20 justify-self-end" />
      </div>
      <div className="divide-y divide-[#E2E8F0]">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className={`px-4 py-3.5 grid grid-cols-12 gap-3 items-center ${
              idx % 2 === 1 ? 'bg-[#FAFBF9]' : 'bg-white'
            }`}
          >
            <div className="col-span-4 sm:col-span-4 space-y-1.5 min-w-0">
              <Bone className={`h-3.5 ${idx % 2 === 0 ? 'w-36' : 'w-28'} max-w-full`} />
              <Bone className="h-3 w-24 max-w-full" />
            </div>
            <div className="hidden sm:block sm:col-span-3">
              <Bone className="h-3.5 w-28 max-w-full" />
            </div>
            <div className="col-span-4 sm:col-span-2">
              <Bone className="h-6 w-20 rounded-full" />
            </div>
            <div className="col-span-4 sm:col-span-3 flex justify-end">
              <Bone className="h-4 w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

/** Skeleton matching ReportsView summary + cashbook table. */
export const ReportsSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Memuat laporan keuangan..." className="space-y-5">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-2.5">
          <Bone className="h-3 w-28" />
          <Bone className="h-6 w-36" />
          <Bone className="h-3 w-20" />
        </div>
      ))}
    </div>
    <TablePageSkeleton rows={5} label="Memuat rincian laporan kas..." />
  </div>
);

/** Skeleton matching AnnouncementsView stacked notice articles. */
export const AnnouncementsSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Memuat pengumuman..." className="space-y-4">
    {[1, 2, 3].map((i) => (
      <div key={i} className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Bone className="h-5 w-24 rounded-full" />
          <Bone className="h-3 w-28" />
        </div>
        <Bone className="h-5 w-64 max-w-full" />
        <div className="space-y-1.5">
          <Bone className="h-3.5 w-full" />
          <Bone className="h-3.5 w-4/5" />
        </div>
      </div>
    ))}
  </div>
);

/** Skeleton matching SiagaWorkspace bootstrap state (header, 4 KPIs, safety status, subtabs). */
export const SiagaWorkspaceSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Memuat modul RuangRT Siaga..." className="space-y-5">
    <div className="rounded-2xl bg-[#173C35] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-2 flex-1">
        <Bone dark className="h-3.5 w-44" />
        <Bone dark className="h-7 w-52 max-w-full" />
      </div>
      <Bone dark className="h-10 w-40 rounded-xl shrink-0" />
    </div>

    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
          <Bone className="h-3 w-24" />
          <Bone className="h-7 w-20" />
          <Bone className="h-3 w-32 max-w-full" />
        </div>
      ))}
    </div>

    {/* SiagaWorkspaceSkeleton matching updated header, 4 KPIs, and safety status */}
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5 flex-1">
          <Bone className="h-4 w-44" />
          <Bone className="h-3 w-72 max-w-full" />
        </div>
        <Bone className="h-4 w-20 shrink-0" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {[1, 2, 3].map((i) => (
          <Bone key={i} className="h-[60px] w-full rounded-xl" />
        ))}
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <Bone className="h-10 flex-1 rounded-lg" />
        <Bone className="h-10 w-32 rounded-lg shrink-0" />
      </div>
    </div>
  </div>
);

/** Compact inline rows skeleton for QRIS settings card and Siaga subpanels. */
export const ListRowsSkeleton: React.FC<{ rows?: number; label?: string }> = ({
  rows = 4,
  label = 'Memuat data...',
}) => (
  <div role="status" aria-live="polite" aria-label={label} className="space-y-3 py-2">
    {Array.from({ length: rows }).map((_, idx) => (
      <div key={idx} className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Bone className="h-9 w-9 rounded-lg shrink-0" />
          <div className="space-y-1.5 flex-1 min-w-0">
            <Bone className={`h-3.5 ${idx % 2 === 0 ? 'w-44' : 'w-32'} max-w-full`} />
            <Bone className="h-3 w-56 max-w-full" />
          </div>
        </div>
        <Bone className="h-4 w-16 shrink-0" />
      </div>
    ))}
  </div>
);

function resolveBootContentSkeleton(): React.ReactNode {
  const path = typeof window !== 'undefined' ? window.location.pathname : '/dashboard';
  if (path.startsWith('/warga-portal')) {
    if (path.startsWith('/warga-portal/siaga')) return <SiagaWorkspaceSkeleton />;
    if (path.startsWith('/warga-portal/laporan')) return <ReportsSkeleton />;
    if (path.startsWith('/warga-portal/pengumuman')) return <AnnouncementsSkeleton />;
    if (path.startsWith('/warga-portal/tagihan')) {
      return <TablePageSkeleton rows={5} withSummaryCards label="Memuat tagihan warga..." />;
    }
    return <ResidentPortalSkeleton />;
  }
  if (path.startsWith('/siaga')) return <SiagaWorkspaceSkeleton />;
  if (path.startsWith('/laporan')) return <ReportsSkeleton />;
  if (path.startsWith('/pengumuman')) return <AnnouncementsSkeleton />;
  if (
    path.startsWith('/warga') ||
    path.startsWith('/tagihan') ||
    path.startsWith('/pembayaran') ||
    path.startsWith('/kas')
  ) {
    return (
      <TablePageSkeleton
        rows={6}
        withSummaryCards={path.startsWith('/tagihan') || path.startsWith('/kas')}
      />
    );
  }
  return <DashboardSkeleton />;
}

/** Full workspace shell skeleton used during auth verification and workspace hydration. */
export const AppBootSkeleton: React.FC<{ label?: string }> = ({
  label = 'Memuat ruang kerja RT/RW Anda...',
}) => {
  const isResidentRoute =
    typeof window !== 'undefined' && window.location.pathname.startsWith('/warga-portal');

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={`min-h-[100svh] bg-[#F5F7F4] flex ${isResidentRoute ? 'pb-16 lg:pb-0' : ''}`}
    >
      {/* Desktop Sidebar Skeleton matching Pastel Eucalyptus rukunin-sidebar-shell */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[264px] rukunin-sidebar-shell shrink-0 sticky top-0 h-screen">
        <div className="h-16 flex items-center justify-between px-4">
          <RukuninLogo variant="light" />
          <Bone className="h-8 w-8 rounded-xl" />
        </div>
        <div className="px-3 pb-2.5">
          <div className="rukunin-sidebar-card rounded-xl px-3 py-2.5 flex items-center gap-2.5">
            <Bone className="h-8 w-8 rounded-lg shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <Bone className="h-3 w-28 max-w-full" />
              <Bone className="h-2.5 w-20 max-w-full" />
            </div>
          </div>
        </div>
        <div className="flex-1 px-3 py-2 space-y-3 overflow-hidden">
          {[1, 2, 3].map((grp) => (
            <div key={grp} className="space-y-1.5">
              <Bone className="h-2.5 w-24 ml-3" />
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-2.5 px-3 py-2">
                  <Bone className="h-4 w-4 rounded shrink-0" />
                  <Bone className={`h-3.5 ${i % 2 === 0 ? 'w-28' : 'w-32'}`} />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="rukunin-sidebar-footer p-3">
          <div className="rukunin-sidebar-card rounded-xl p-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bone className="h-8 w-8 rounded-lg shrink-0" />
              <div className="space-y-1.5 min-w-0">
                <Bone className="h-3 w-20" />
                <Bone className="h-2.5 w-24" />
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <Bone className="h-8 w-8 rounded-xl" />
              <Bone className="h-8 w-8 rounded-xl" />
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Skeleton */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 lg:h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Bone className="lg:hidden h-6 w-6 rounded shrink-0" />
            <div className="lg:hidden">
              <RukuninLogo variant="light" />
            </div>
            <Bone className="hidden lg:block h-4 w-56" />
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline text-xs font-medium text-[#52605A]">{label}</span>
            <Bone className="h-6 w-24 rounded-full" />
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-7xl w-full mx-auto">
          {resolveBootContentSkeleton()}
        </main>
      </div>

      {/* Mobile Bottom Nav Skeleton when hydrating ResidentPortal */}
      {isResidentRoute && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white border-t border-[#E2E8F0] grid grid-cols-5 items-center px-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <Bone className="h-5 w-5 rounded" />
              <Bone className="h-2.5 w-10" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
