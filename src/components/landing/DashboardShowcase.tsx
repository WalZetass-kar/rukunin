import React, { useState } from 'react';
import { CheckCircle2, Clock, QrCode, BarChart3, CreditCard, FileSpreadsheet, LayoutDashboard, Users, Wallet } from 'lucide-react';
import { motion } from 'motion/react';
import { RukuninLogo } from '../RukuninLogo.tsx';
import { MotionCard, WordRevealTitle } from './MotionPrimitives.tsx';

interface DemoTriggerProps {
  onStartDemo: (role: 'rt_chair' | 'resident') => void;
  demoBusy: 'rt_chair' | 'resident' | null;
}

const SIMULATED_CASH_ACCOUNTS = [
  { name: 'Kas Kebersihan', balance: 'Rp 6.850.000', share: '37%' },
  { name: 'Kas Keamanan & Ronda', balance: 'Rp 7.420.000', share: '40%' },
  { name: 'Kas Sosial Warga', balance: 'Rp 4.180.000', share: '23%' },
];

const SIMULATED_CASHFLOW = [
  { month: 'Sep', income: 3900000, expense: 1450000 },
  { month: 'Okt', income: 4100000, expense: 2100000 },
  { month: 'Nov', income: 4050000, expense: 1680000 },
  { month: 'Des', income: 4250000, expense: 1820000 },
];

const SIMULATED_TRANSACTIONS = [
  {
    id: 'tx-1',
    title: 'Iuran Kebersihan & Ronda · Blok B-03 (QRIS)',
    account: 'Kas Kebersihan & Keamanan',
    date: '12 Des, 09:14',
    amount: '+Rp 85.000',
    direction: 1 as const,
    status: 'Terposting',
    statusTone: 'ok' as const,
  },
  {
    id: 'tx-2',
    title: 'Iuran Warga · Blok A-05 (Transfer Bank)',
    account: 'Menunggu cek bukti transfer',
    date: '12 Des, 08:42',
    amount: '+Rp 100.000',
    direction: 1 as const,
    status: 'Menunggu Verifikasi',
    statusTone: 'warn' as const,
  },
  {
    id: 'tx-3',
    title: 'Retribusi Angkut Sampah Lingkungan',
    account: 'Kas Kebersihan',
    date: '10 Des, 15:20',
    amount: '-Rp 950.000',
    direction: -1 as const,
    status: 'Terposting',
    statusTone: 'ok' as const,
  },
  {
    id: 'tx-4',
    title: 'Perbaikan Lampu Jalan & Pos Ronda 2',
    account: 'Kas Keamanan & Ronda',
    date: '09 Des, 19:05',
    amount: '-Rp 620.000',
    direction: -1 as const,
    status: 'Menunggu Persetujuan Ketua RT',
    statusTone: 'warn' as const,
  },
];

function formatCompactRp(value: number): string {
  return `Rp ${(value / 1_000_000).toFixed(2).replace('.', ',')} jt`;
}

export const HeroDashboardPreview: React.FC = () => {
  return (
    <div
      data-ui="true"
      aria-label="Pratinjau antarmuka dashboard Rukunin menggunakan data simulasi"
      className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden"
    >
      {/* App Window Topbar */}
      <div className="px-4 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAF8] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-semibold text-[#173C35] truncate">
            RT 05 / RW 03 Taman Harmoni
          </span>
          <span className="text-[13px] text-[#3F4A45] hidden sm:inline">· Bendahara</span>
        </div>
        <span className="text-[13px] font-medium text-[#3F4A45] bg-[#EAEFEA] px-2.5 py-0.5 rounded">
          Data Simulasi
        </span>
      </div>

      {/* App Shell Preview */}
      <div className="grid grid-cols-1 sm:grid-cols-12">
        {/* Mini Forest Sidebar */}
        <div className="hidden sm:flex sm:col-span-4 bg-[#173C35] text-white p-4 flex-col justify-between">
          <div className="space-y-4">
            <RukuninLogo variant="dark" className="scale-90 origin-left" />
            <ul className="space-y-1 text-[13px]">
              {[
                { label: 'Dashboard', icon: LayoutDashboard, active: true },
                { label: 'Warga & Rumah', icon: Users, active: false },
                { label: 'Tagihan', icon: FileSpreadsheet, active: false },
                { label: 'Pembayaran', icon: CreditCard, active: false },
                { label: 'Kas & Transaksi', icon: Wallet, active: false },
                { label: 'Laporan', icon: BarChart3, active: false },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <li
                    key={item.label}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md ${
                      item.active ? 'bg-[#2E765D] text-white font-semibold' : 'text-white/85'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <p className="pt-4 mt-4 border-t border-white/15 text-[13px] text-white/85">
            48 rumah tangga terdata
          </p>
        </div>

        {/* Workspace Summary Panel */}
        <div className="sm:col-span-8 p-4 sm:p-5 space-y-4 bg-white">
          <div className="rounded-lg bg-[#F5F7F4] p-4">
            <p className="text-[13px] font-medium text-[#3F4A45]">
              Saldo Kas Gabungan (3 akun kas aktif)
            </p>
            <p className="mt-1 text-2xl font-bold text-[#173C35] tabular-nums">
              Rp 18.450.000
            </p>
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] grid grid-cols-2 gap-3 text-[13px]">
              <div>
                <span className="text-[#3F4A45] block">Pemasukan Des</span>
                <span className="font-semibold text-[#173C35] tabular-nums">+Rp 4.250.000</span>
              </div>
              <div>
                <span className="text-[#3F4A45] block">Tagihan Tertunggak</span>
                <span className="font-semibold text-[#92400E] tabular-nums">Rp 650.000</span>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-semibold text-[#202925]">Saldo per Buku Kas</span>
              <span className="text-[#3F4A45]">Kolektibilitas 86%</span>
            </div>
            <div className="divide-y divide-[#F1F5F9] rounded-lg bg-[#F5F7F4] px-3.5">
              {SIMULATED_CASH_ACCOUNTS.map((acc) => (
                <div key={acc.name} className="py-2 flex items-center justify-between text-[13px]">
                  <span className="text-[#202925]">{acc.name}</span>
                  <span className="font-semibold text-[#173C35] tabular-nums">{acc.balance}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg bg-[#FEF3C7]/75 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13px]">
            <span className="text-[#202925]">
              <strong className="text-[#92400E]">2 bukti QRIS</strong> menunggu verifikasi bendahara
            </span>
            <a
              href="#showcase"
              className="font-semibold text-[#173C35] underline underline-offset-4 whitespace-nowrap"
            >
              Lihat detail
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export const DashboardShowcase: React.FC<DemoTriggerProps> = ({ onStartDemo, demoBusy }) => {
  const [previewRole, setPreviewRole] = useState<'admin' | 'resident'>('admin');
  const [hoveredMonth, setHoveredMonth] = useState<string>('Des');

  const maxCashflow = 4_500_000;
  const activeMonthData =
    SIMULATED_CASHFLOW.find((m) => m.month === hoveredMonth) ?? SIMULATED_CASHFLOW[3];

  return (
    <section
      id="showcase"
      aria-labelledby="showcase-heading"
      className="scroll-mt-20 py-20 lg:py-28 bg-white"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <WordRevealTitle
              as="h2"
              id="showcase-heading"
              text="Satu sistem pengurus dan warga."
              className="text-[clamp(1.65rem,3.2vw,2.6rem)] font-bold text-[#173C35] tracking-[-0.02em] leading-[1.12]"
            />
            <p className="text-base sm:text-lg text-[#202925] max-w-[56ch] leading-relaxed">
              Seluruh angka di bawah menggunakan data simulasi RT 05 / RW 03 Taman Harmoni yang
              konsisten dengan modul di dalam aplikasi Rukunin.
            </p>
          </div>

          {/* Role Switcher on flat surface tray */}
          <div
            role="tablist"
            aria-label="Pilih sudut pandang pratinjau aplikasi"
            className="w-full sm:w-auto grid grid-cols-2 sm:inline-flex rounded-lg bg-[#EAEFEA] p-1 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={previewRole === 'admin'}
              onClick={() => setPreviewRole('admin')}
              className={`min-h-[44px] px-3 sm:px-5 rounded-md text-sm font-semibold transition-colors whitespace-nowrap text-center ${
                previewRole === 'admin'
                  ? 'bg-[#173C35] text-white'
                  : 'text-[#202925] hover:bg-white/60'
              }`}
            >
              Dashboard Pengurus
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewRole === 'resident'}
              onClick={() => setPreviewRole('resident')}
              className={`min-h-[44px] px-3 sm:px-5 rounded-md text-sm font-semibold transition-colors whitespace-nowrap text-center ${
                previewRole === 'resident'
                  ? 'bg-[#173C35] text-white'
                  : 'text-[#202925] hover:bg-white/60'
              }`}
            >
              Portal Warga
            </button>
          </div>
        </div>

        {/* Product Showcase Stage (split data-ui fragments so each fragment is compact and never wraps headings) */}
        <div className="rounded-xl bg-[#EAEFEA] p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2.5 text-sm">
              <span className="font-semibold text-[#173C35]">RT 05 / RW 03 Taman Harmoni</span>
              <span className="text-[#52605A]" aria-hidden="true">/</span>
              <span className="text-[#202925]">
                {previewRole === 'admin' ? 'Ringkasan Keuangan & Tagihan' : 'Portal Warga · Blok B-03'}
              </span>
            </div>
            <span className="text-[13px] font-medium text-[#202925] bg-white px-3 py-1 rounded">
              Simulasi Interaktif · Des 2026
            </span>
          </div>

          {previewRole === 'admin' ? (
            <motion.div
              key="admin"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="space-y-5"
            >
              {/* 4 KPI Strip (pure type, no corner icon tiles per app-screens.md) */}
              <div data-ui="true" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <MotionCard delay={0} className="rounded-lg bg-[#173C35] text-white p-4">
                  <p className="text-[13px] text-white/85">Saldo Kas Gabungan</p>
                  <p className="mt-1.5 text-2xl font-bold tabular-nums">
                    Rp 18.450.000
                  </p>
                  <p className="mt-1 text-[13px] text-white/85">3 akun kas terpisah aktif</p>
                </MotionCard>

                <MotionCard delay={0.05} className="rounded-lg bg-white p-4">
                  <p className="text-[13px] text-[#3F4A45]">Pemasukan (Des 2026)</p>
                  <p className="mt-1.5 text-2xl font-bold text-[#173C35] tabular-nums">
                    +Rp 4.250.000
                  </p>
                  <p className="mt-1 text-[13px] text-[#3F4A45]">Tunai, Transfer Bank &amp; QRIS</p>
                </MotionCard>

                <MotionCard delay={0.1} className="rounded-lg bg-white p-4">
                  <p className="text-[13px] text-[#3F4A45]">Pengeluaran (Des 2026)</p>
                  <p className="mt-1.5 text-2xl font-bold text-[#B91C1C] tabular-nums">
                    -Rp 1.820.000
                  </p>
                  <p className="mt-1 text-[13px] text-[#3F4A45]">Tercatat dengan bukti &amp; approval</p>
                </MotionCard>

                <MotionCard delay={0.15} className="rounded-lg bg-white p-4">
                  <p className="text-[13px] text-[#3F4A45]">Tagihan Tertunggak</p>
                  <p className="mt-1.5 text-2xl font-bold text-[#202925] tabular-nums">
                    Rp 650.000
                  </p>
                  <p className="mt-1 text-[13px] text-[#3F4A45]">7 dari 48 rumah belum lunas</p>
                </MotionCard>
              </div>

              {/* Chart + Transaction Feed (each marked individually as data-ui) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Bar Chart */}
                <MotionCard delay={0.1} hoverLift={false} className="lg:col-span-7">
                  <div data-ui="true" className="rounded-lg border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between h-full">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-base font-semibold text-[#202925]">
                          Perbandingan Kas Masuk &amp; Keluar (Sep–Des 2026)
                        </p>
                        <p className="text-[13px] text-[#3F4A45]">
                          Pilih bulan untuk membandingkan arus masuk dan keluar dalam data simulasi
                        </p>
                      </div>
                      <div className="text-right text-[13px] bg-[#F5F7F4] rounded-md px-3 py-1.5">
                        <span className="font-semibold text-[#173C35]">{activeMonthData.month} 2026: </span>
                        <span className="text-[#173C35] tabular-nums font-semibold">
                          +{formatCompactRp(activeMonthData.income)}
                        </span>
                        <span className="mx-1 text-[#CBD5E1]">/</span>
                        <span className="text-[#B91C1C] tabular-nums font-semibold">
                          -{formatCompactRp(activeMonthData.expense)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-4 gap-3 sm:gap-5 items-end h-44 pt-4 border-b border-[#E2E8F0] pb-2">
                      {SIMULATED_CASHFLOW.map((item) => {
                        const incPct = Math.round((item.income / maxCashflow) * 100);
                        const expPct = Math.round((item.expense / maxCashflow) * 100);
                        const selected = hoveredMonth === item.month;
                        return (
                          <button
                            key={item.month}
                            type="button"
                            onMouseEnter={() => setHoveredMonth(item.month)}
                            onFocus={() => setHoveredMonth(item.month)}
                            onClick={() => setHoveredMonth(item.month)}
                            aria-label={`${item.month}: pemasukan ${formatCompactRp(item.income)}, pengeluaran ${formatCompactRp(item.expense)}`}
                            className={`group flex flex-col items-center justify-end h-full rounded-md px-2 pt-2 transition-colors ${
                              selected ? 'bg-[#F5F7F4]' : 'hover:bg-[#F5F7F4]/60'
                            }`}
                          >
                            <div className="w-full flex items-end justify-center gap-1.5 sm:gap-2 flex-1">
                              <div
                                style={{ height: `${incPct}%` }}
                                className="w-5 sm:w-7 rounded-t bg-[#2E765D] transition-[height] duration-200"
                              />
                              <div
                                style={{ height: `${expPct}%` }}
                                className="w-5 sm:w-7 rounded-t bg-[#DC2626]/85 transition-[height] duration-200"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-2 grid grid-cols-4 gap-3 sm:gap-5 text-center text-[13px] font-medium text-[#3F4A45]">
                      {SIMULATED_CASHFLOW.map((item) => (
                        <span
                          key={item.month}
                          className={hoveredMonth === item.month ? 'text-[#173C35] font-bold' : ''}
                        >
                          {item.month}
                        </span>
                      ))}
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#3F4A45]">
                      <div className="flex items-center gap-4">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-xs bg-[#2E765D]" /> Pemasukan
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626]/85" /> Pengeluaran
                        </span>
                      </div>
                      <span>Kolektibilitas iuran periode berjalan: <strong className="text-[#173C35]">86%</strong></span>
                    </div>
                  </div>
                </MotionCard>

                {/* Recent Transactions */}
                <MotionCard delay={0.16} hoverLift={false} className="lg:col-span-5">
                  <div data-ui="true" className="rounded-lg border border-[#E2E8F0] bg-white p-5 h-full">
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-base font-semibold text-[#202925]">Riwayat Transaksi Terkini</p>
                      <span className="text-[13px] text-[#3F4A45]">Jejak permanen</span>
                    </div>
                    <div className="divide-y divide-[#F1F5F9]">
                      {SIMULATED_TRANSACTIONS.map((tx) => (
                        <div key={tx.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[#202925] truncate">{tx.title}</p>
                            <p className="mt-0.5 text-[13px] text-[#3F4A45] truncate">
                              {tx.account} · {tx.date}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className={`text-[13px] font-bold tabular-nums ${
                                tx.direction === 1 ? 'text-[#173C35]' : 'text-[#B91C1C]'
                              }`}
                            >
                              {tx.amount}
                            </p>
                            <p
                              className={`mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium ${
                                tx.statusTone === 'ok' ? 'text-[#173C35]' : 'text-[#92400E]'
                              }`}
                            >
                              {tx.statusTone === 'ok' ? (
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>{tx.status}</span>
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </MotionCard>
              </div>
            </motion.div>
          ) : (
            /* Resident Portal Preview */
            <motion.div
              key="resident"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              <MotionCard hoverLift className="lg:col-span-7">
                <div data-ui="true" className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4 h-full">
                  <div className="rounded-lg bg-[#173C35] text-white p-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                      <p className="text-[13px] text-white/90">Dewi Lestari · Blok B-03</p>
                      <p className="mt-1 text-[13px] text-white/90">Tagihan Rumah Tangga Belum Lunas</p>
                      <p className="mt-0.5 text-2xl font-bold tabular-nums">Rp 100.000</p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#2E765D] px-3 py-2 text-[13px] font-semibold text-white">
                      <QrCode className="w-4 h-4" aria-hidden="true" />
                      Bayar via QRIS / Transfer
                    </span>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-[#202925]">Rincian Tagihan Des 2026</p>
                    <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-lg px-3.5">
                      {[
                        { name: 'Iuran Kebersihan', due: 'Jatuh tempo 10 Des 2026', amount: 'Rp 35.000' },
                        { name: 'Iuran Keamanan & Ronda', due: 'Jatuh tempo 10 Des 2026', amount: 'Rp 50.000' },
                        { name: 'Kas Sosial Warga', due: 'Jatuh tempo 10 Des 2026', amount: 'Rp 15.000' },
                      ].map((inv) => (
                        <div key={inv.name} className="py-2.5 flex items-center justify-between text-[13px]">
                          <div>
                            <p className="font-semibold text-[#202925]">{inv.name}</p>
                            <p className="text-[#3F4A45]">{inv.due}</p>
                          </div>
                          <span className="font-bold text-[#173C35] tabular-nums">{inv.amount}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </MotionCard>

              <MotionCard delay={0.08} hoverLift className="lg:col-span-5">
                <div data-ui="true" className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4 h-full">
                  <div>
                    <p className="text-base font-semibold text-[#202925]">Transparansi Kas Lingkungan</p>
                    <p className="mt-0.5 text-[13px] text-[#3F4A45]">
                      Warga melihat saldo agregat lingkungan tanpa membuka data pribadi rumah tangga lain.
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#F5F7F4] p-4">
                    <p className="text-[13px] text-[#3F4A45]">Total Saldo Kas RT</p>
                    <p className="mt-1 text-2xl font-bold text-[#173C35] tabular-nums">
                      Rp 18.450.000
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[13px] text-[#3F4A45]">
                      <span>Masuk: +Rp 4.250.000</span>
                      <span>Keluar: -Rp 1.820.000</span>
                    </div>
                  </div>
                  <div className="divide-y divide-[#F1F5F9]">
                    {SIMULATED_CASH_ACCOUNTS.map((acc) => (
                      <div key={acc.name} className="py-2.5 flex items-center justify-between text-[13px]">
                        <span className="text-[#3F4A45]">{acc.name}</span>
                        <span className="font-semibold text-[#173C35] tabular-nums">{acc.balance}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </MotionCard>
            </motion.div>
          )}
        </div>

        {/* Direct Demo Launcher Strip separated by solid surface fill, no hairline */}
        <div className="rounded-xl bg-[#EAEFEA] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-base text-[#202925] max-w-[56ch]">
            Coba langsung alur pengurus maupun portal warga pada sesi demo lokal di browser Anda.
          </p>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onStartDemo('rt_chair')}
              disabled={demoBusy !== null}
              className="min-h-[44px] px-5 rounded-lg bg-[#173C35] hover:bg-[#1f4f46] text-white text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {demoBusy === 'rt_chair' ? 'Menyiapkan...' : 'Masuk Demo Pengurus RT'}
            </button>
            <button
              type="button"
              onClick={() => onStartDemo('resident')}
              disabled={demoBusy !== null}
              className="min-h-[44px] px-5 rounded-lg bg-white hover:bg-[#F5F7F4] text-[#173C35] text-sm font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {demoBusy === 'resident' ? 'Menyiapkan...' : 'Masuk Demo Portal Warga'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
