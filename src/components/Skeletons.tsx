import React from 'react';
import { RukuninLogo } from './RukuninLogo.tsx';

interface BoneProps {
  className?: string;
  dark?: boolean;
}

/** Single shimmer bone primitive aligned with Rukunin forest/sage tones. */
export const Bone: React.FC<BoneProps> = ({ className = '', dark = false }) => (
  <div
    aria-hidden="true"
    className={`${dark ? 'skeleton-shimmer-dark' : 'skeleton-shimmer'} rounded-md ${className}`}
  />
);

/** Full workspace shell skeleton used during auth verification and workspace hydration. */
export const AppBootSkeleton: React.FC<{ label?: string }> = ({
  label = 'Memuat ruang kerja RT/RW Anda...',
}) => (
  <div
    role="status"
    aria-live="polite"
    aria-label={label}
    className="min-h-[100svh] bg-[#F5F7F4] flex"
  >
    {/* Desktop Sidebar Skeleton */}
    <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#173C35] text-white shrink-0 p-4 space-y-6">
      <div className="h-10 flex items-center px-1">
        <RukuninLogo variant="dark" />
      </div>
      <div className="space-y-2 pb-4 border-b border-white/10">
        <Bone dark className="h-3 w-24" />
        <Bone dark className="h-7 w-full rounded-lg" />
      </div>
      <div className="space-y-2 flex-1">
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="flex items-center gap-3 px-2 py-2">
            <Bone dark className="h-4 w-4 rounded" />
            <Bone dark className={`h-3.5 ${i % 2 === 0 ? 'w-28' : 'w-36'}`} />
          </div>
        ))}
      </div>
      <div className="pt-4 border-t border-white/10 flex items-center gap-3">
        <Bone dark className="h-8 w-8 rounded-full shrink-0" />
        <div className="space-y-1.5 flex-1">
          <Bone dark className="h-3 w-24" />
          <Bone dark className="h-2.5 w-32" />
        </div>
      </div>
    </aside>

    {/* Main Content Skeleton */}
    <div className="flex-1 min-w-0 flex flex-col">
      <header className="h-14 lg:h-16 bg-white border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="lg:hidden">
            <RukuninLogo variant="light" />
          </div>
          <Bone className="hidden lg:block h-4 w-48" />
        </div>
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-medium text-[#52605A]">{label}</span>
          <Bone className="h-8 w-24 rounded-full" />
        </div>
      </header>

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-7 max-w-7xl w-full mx-auto">
        <DashboardSkeleton />
      </main>
    </div>
  </div>
);

/** Dashboard skeleton matching Siaga banner, circular Talkie/SOS buttons, KPIs, and chart. */
export const DashboardSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Memuat ringkasan dashboard..." className="space-y-6">
    {/* Rukunin Siaga Hero Strip Skeleton */}
    <div className="rounded-2xl bg-[#173C35] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
      <div className="space-y-3 flex-1">
        <Bone dark className="h-3.5 w-52" />
        <Bone dark className="h-7 w-72 max-w-full" />
        <Bone dark className="h-4 w-64 max-w-full" />
      </div>
      <div className="flex flex-col items-center gap-3.5 shrink-0 self-center">
        <Bone dark className="w-24 h-24 rounded-full" />
        <Bone dark className="w-24 h-24 rounded-full" />
      </div>
    </div>

    {/* 4 KPI Strip */}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div className="rounded-xl bg-[#173C35] p-5 space-y-3">
        <Bone dark className="h-3.5 w-28" />
        <Bone dark className="h-7 w-36" />
        <Bone dark className="h-3 w-24" />
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
          <Bone className="h-3.5 w-32" />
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
          <Bone className="h-3 w-64" />
        </div>
        <div className="h-56 flex items-end justify-around gap-4 pt-6 border-b border-[#E2E8F0] pb-2">
          {[68, 82, 54, 90, 74].map((h, idx) => (
            <div key={idx} className="flex items-end gap-2 h-full">
              <Bone className="w-6 sm:w-8 rounded-t" />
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

/** Skeleton matching ResidentPortal Beranda layout. */
export const ResidentPortalSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Memuat portal warga..." className="grid grid-cols-1 lg:grid-cols-12 gap-6">
    <div className="lg:col-span-7 space-y-5">
      {/* Household Debt Summary Card */}
      <div className="rounded-2xl bg-[#173C35] p-6 space-y-5">
        <div className="space-y-2">
          <Bone dark className="h-3.5 w-44" />
          <Bone dark className="h-6 w-52" />
        </div>
        <div className="pt-4 border-t border-white/15 flex items-end justify-between gap-4">
          <div className="space-y-2">
            <Bone dark className="h-3 w-48" />
            <Bone dark className="h-8 w-40" />
          </div>
          <Bone dark className="h-11 w-32 rounded-xl" />
        </div>
      </div>

      {/* Siaga Circular Quick Buttons Card */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2 flex-1">
          <Bone className="h-3 w-40" />
          <Bone className="h-4 w-56" />
          <Bone className="h-3 w-72 max-w-full" />
        </div>
        <div className="flex flex-col items-center gap-3 shrink-0 self-center">
          <Bone className="w-24 h-24 rounded-full" />
          <Bone className="w-24 h-24 rounded-full" />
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

/** Reusable table / record-list skeleton for Households, Invoices, Payments, and Ledger views. */
export const TablePageSkeleton: React.FC<{
  rows?: number;
  withSummaryCards?: boolean;
  label?: string;
}> = ({ rows = 6, withSummaryCards = false, label = 'Memuat daftar data...' }) => (
  <div role="status" aria-live="polite" aria-label={label} className="space-y-4">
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
      <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAF8] flex items-center justify-between gap-4">
        <Bone className="h-3.5 w-36" />
        <Bone className="h-3.5 w-24" />
      </div>
      <div className="divide-y divide-[#F1F5F9]">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Bone className="h-9 w-12 rounded-lg shrink-0" />
              <div className="space-y-1.5 min-w-0 flex-1">
                <Bone className={`h-3.5 ${idx % 2 === 0 ? 'w-48' : 'w-40'} max-w-full`} />
                <Bone className="h-3 w-32 max-w-full" />
              </div>
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <Bone className="hidden sm:block h-6 w-24 rounded-full" />
              <Bone className="h-4 w-20" />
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

/** Skeleton matching SiagaWorkspace bootstrap state. */
export const SiagaWorkspaceSkeleton: React.FC = () => (
  <div role="status" aria-live="polite" aria-label="Memuat modul Rukunin Siaga..." className="space-y-5">
    <div className="rounded-2xl bg-[#173C35] p-6 space-y-3">
      <Bone dark className="h-3.5 w-48" />
      <Bone dark className="h-7 w-80 max-w-full" />
      <Bone dark className="h-4 w-96 max-w-full" />
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-2">
          <Bone className="h-3 w-24" />
          <Bone className="h-7 w-20" />
          <Bone className="h-3 w-32" />
        </div>
      ))}
    </div>
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
      <Bone className="h-4 w-48" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[1, 2, 3].map((i) => (
          <Bone key={i} className="h-16 w-full rounded-xl" />
        ))}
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
