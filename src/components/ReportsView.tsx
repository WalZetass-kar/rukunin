import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Eye, Printer } from 'lucide-react';
import { apiJson, authFetch } from '../lib/firebase.ts';
import { formatDateTimeId, formatRupiah } from '../lib/format.ts';
import { ReportsSkeleton } from './Skeletons.tsx';
import { AnimatedMoneyDisplay, MoneyDisplay } from './UIPrimitives.tsx';

interface ReportData {
  totalBalance: string;
  totalIncome: string;
  totalExpense: string;
  cashAccounts: Array<{
    id: string;
    name: string;
    openingBalance: string;
    totalIncome: string;
    totalExpense: string;
    currentBalance: string;
  }>;
  invoiceStats: {
    totalBilled: string;
    totalCollected: string;
    totalOutstanding: string;
    paidCount: number;
    partialCount: number;
    unpaidCount: number;
    overdueCount: number;
  };
  monthlyCashflow: Array<{ month: string; pemasukan: number; pengeluaran: number }>;
}

export const ReportsView: React.FC<{ tenantName: string; role: string }> = ({ tenantName, role }) => {
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [printPreview, setPrintPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canExportCsv = role === 'rt_chair' || role === 'treasurer';

  useEffect(() => {
    apiJson<ReportData>('/api/v1/reports/summary')
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal memuat laporan.'))
      .finally(() => setLoading(false));
  }, []);

  const handleDownloadCsv = async () => {
    setDownloading(true);
    setError(null);
    try {
      const res = await authFetch('/api/v1/reports/export?format=csv');
      if (!res.ok) throw new Error('Gagal mengunduh berkas CSV.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-keuangan-${tenantName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengekspor CSV.');
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return <ReportsSkeleton />;
  }

  if (!report) {
    return (
      <div className="rounded-xl border border-[#DC2626]/30 bg-red-50 p-5 text-sm text-[#DC2626]">
        {error || 'Laporan tidak tersedia.'}
      </div>
    );
  }

  const billed = Number(report.invoiceStats.totalBilled) || 0;
  const collected = Number(report.invoiceStats.totalCollected) || 0;
  const pct = billed > 0 ? Math.min(100, Math.round((collected / billed) * 100)) : 0;

  const totalOpening = report.cashAccounts.reduce(
    (sum, acc) => sum + (Number(acc.openingBalance) || 0),
    0,
  );
  const totalInvoicesCount =
    report.invoiceStats.paidCount +
    report.invoiceStats.partialCount +
    report.invoiceStats.unpaidCount +
    report.invoiceStats.overdueCount;
  const printedAt = formatDateTimeId(new Date());

  return (
    <div className="space-y-6">
      {/* Header & Actions (Hidden on Print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#173C35] tracking-tight">Laporan Keuangan RT</h1>
          <p className="text-xs text-[#64748B] mt-0.5">
            Rekapitulasi agregat saldo kas, arus kas bulanan, dan realisasi penagihan iuran {tenantName}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPrintPreview((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
              printPreview
                ? 'border-[#111111] bg-[#111111] text-white'
                : 'border-[#E2E8F0] bg-white text-[#1F2937] hover:bg-[#F5F7F4]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{printPreview ? 'Kembali ke Tampilan Layar' : 'Pratinjau Format Cetak'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#173C35] hover:bg-[#F5F7F4] transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak / PDF</span>
          </button>
          {canExportCsv && (
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-medium hover:bg-[#1f4f46] transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Mengunduh...' : 'Ekspor CSV'}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="no-print rounded-lg border border-[#DC2626]/30 bg-red-50 px-4 py-2.5 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {/* ==================================================================== */}
      {/* MONOCHROME PRINT SHEET (Shown in Print + Optional Screen Preview)    */}
      {/* ==================================================================== */}
      <section
        aria-label="Laporan keuangan versi cetak hitam-putih"
        className={`print-report bg-white text-[#111111] print:border-0 print:rounded-none print:p-0 print:shadow-none ${
          printPreview
            ? 'block rounded-xl border border-[#CBD5E1] p-6 sm:p-10 shadow-xs'
            : 'hidden print:block'
        }`}
      >
        {/* Kop Laporan */}
        <header className="pb-3.5 border-b border-[#111111] flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-widest font-semibold text-[#111111]">
              Laporan Transparansi Keuangan Warga
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#111111]">{tenantName}</h2>
          </div>
          <div className="text-xs text-[#111111] sm:text-right space-y-0.5">
            <p>
              Tanggal Cetak: <span className="font-semibold tabular-nums">{printedAt}</span>
            </p>
            <p>Mata Uang: Rupiah (IDR)</p>
          </div>
        </header>

        {/* 1. Ringkasan Kas Lingkungan */}
        <div className="print-section mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#111111] mb-2">
            1. Ringkasan Keuangan Keseluruhan
          </h3>
          <table className="print-table text-xs">
            <colgroup>
              <col className="w-[65%]" />
              <col className="w-[35%]" />
            </colgroup>
            <thead>
              <tr>
                <th className="text-left">Keterangan</th>
                <th className="text-right">Jumlah (Rp)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="font-medium">Saldo Awal Seluruh Kas</td>
                <td className="text-right font-mono-tabular">{formatRupiah(totalOpening)}</td>
              </tr>
              <tr>
                <td className="font-medium">Total Uang Masuk (Iuran &amp; Pemasukan Lain)</td>
                <td className="text-right font-mono-tabular">+ {formatRupiah(report.totalIncome)}</td>
              </tr>
              <tr>
                <td className="font-medium">Total Uang Keluar (Biaya &amp; Operasional RT)</td>
                <td className="text-right font-mono-tabular">- {formatRupiah(report.totalExpense)}</td>
              </tr>
              <tr className="print-total">
                <td className="text-sm">Sisa Saldo Kas RT Saat Ini</td>
                <td className="text-right text-sm font-mono-tabular">{formatRupiah(report.totalBalance)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 2. Rincian per Pos Kas */}
        <div className="print-section mt-6">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#111111] mb-2">
            2. Rincian Saldo per Pos Kas
          </h3>
          <table className="print-table text-xs">
            <colgroup>
              <col className="w-[6%]" />
              <col className="w-[30%]" />
              <col className="w-[16%]" />
              <col className="w-[16%]" />
              <col className="w-[16%]" />
              <col className="w-[16%]" />
            </colgroup>
            <thead>
              <tr>
                <th className="text-center">No</th>
                <th className="text-left">Nama Pos Kas</th>
                <th className="text-right">Saldo Awal</th>
                <th className="text-right">Uang Masuk</th>
                <th className="text-right">Uang Keluar</th>
                <th className="text-right">Saldo Akhir</th>
              </tr>
            </thead>
            <tbody>
              {report.cashAccounts.map((acc, idx) => (
                <tr key={acc.id}>
                  <td className="text-center tabular-nums">{idx + 1}</td>
                  <td className="font-medium">{acc.name}</td>
                  <td className="text-right font-mono-tabular">{formatRupiah(acc.openingBalance)}</td>
                  <td className="text-right font-mono-tabular">{formatRupiah(acc.totalIncome)}</td>
                  <td className="text-right font-mono-tabular">{formatRupiah(acc.totalExpense)}</td>
                  <td className="text-right font-semibold font-mono-tabular">
                    {formatRupiah(acc.currentBalance)}
                  </td>
                </tr>
              ))}
              <tr className="print-total">
                <td colSpan={2} className="text-left">
                  TOTAL SELURUH POS KAS
                </td>
                <td className="text-right font-mono-tabular">{formatRupiah(totalOpening)}</td>
                <td className="text-right font-mono-tabular">{formatRupiah(report.totalIncome)}</td>
                <td className="text-right font-mono-tabular">{formatRupiah(report.totalExpense)}</td>
                <td className="text-right font-mono-tabular">{formatRupiah(report.totalBalance)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 3. Ringkasan Iuran Warga */}
        <div className="print-section mt-6">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#111111] mb-2">
            3. Ringkasan Pembayaran Iuran Warga
          </h3>
          <table className="print-table text-xs">
            <colgroup>
              <col className="w-[65%]" />
              <col className="w-[35%]" />
            </colgroup>
            <thead>
              <tr>
                <th className="text-left">Status Penagihan Iuran</th>
                <th className="text-right">Nilai / Jumlah</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="font-medium">
                  Total Tagihan Iuran yang Diterbitkan ({totalInvoicesCount} tagihan)
                </td>
                <td className="text-right font-mono-tabular font-semibold">
                  {formatRupiah(report.invoiceStats.totalBilled)}
                </td>
              </tr>
              <tr>
                <td className="font-medium">Sudah Dibayar Warga ({pct}% dari total tagihan)</td>
                <td className="text-right font-mono-tabular font-semibold">
                  {formatRupiah(report.invoiceStats.totalCollected)}
                </td>
              </tr>
              <tr>
                <td className="font-medium">Belum Dibayar / Masih Menunggak</td>
                <td className="text-right font-mono-tabular font-semibold">
                  {formatRupiah(report.invoiceStats.totalOutstanding)}
                </td>
              </tr>
              <tr className="print-total">
                <td colSpan={2} className="text-left font-normal">
                  Rincian Status:{' '}
                  <strong className="font-mono-tabular">{report.invoiceStats.paidCount}</strong> Lunas ·{' '}
                  <strong className="font-mono-tabular">{report.invoiceStats.partialCount}</strong> Dibayar Sebagian ·{' '}
                  <strong className="font-mono-tabular">{report.invoiceStats.unpaidCount}</strong> Belum Bayar ·{' '}
                  <strong className="font-mono-tabular">{report.invoiceStats.overdueCount}</strong> Lewat Jatuh Tempo
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 4. Rekap Bulanan (Tabel Monokrom Presisi) */}
        <div className="print-section mt-6">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#111111] mb-2">
            4. Rekapitulasi Arus Kas per Bulan
          </h3>
          {report.monthlyCashflow.length === 0 ? (
            <table className="print-table text-xs">
              <tbody>
                <tr>
                  <td>Belum ada catatan mutasi kas bulanan pada periode ini.</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <table className="print-table text-xs">
              <colgroup>
                <col className="w-[28%]" />
                <col className="w-[24%]" />
                <col className="w-[24%]" />
                <col className="w-[24%]" />
              </colgroup>
              <thead>
                <tr>
                  <th className="text-left">Bulan</th>
                  <th className="text-right">Uang Masuk</th>
                  <th className="text-right">Uang Keluar</th>
                  <th className="text-right">Selisih Bersih</th>
                </tr>
              </thead>
              <tbody>
                {report.monthlyCashflow.map((row) => {
                  const net = (Number(row.pemasukan) || 0) - (Number(row.pengeluaran) || 0);
                  return (
                    <tr key={row.month}>
                      <td className="font-medium">{row.month}</td>
                      <td className="text-right font-mono-tabular">{formatRupiah(row.pemasukan)}</td>
                      <td className="text-right font-mono-tabular">{formatRupiah(row.pengeluaran)}</td>
                      <td className="text-right font-semibold font-mono-tabular">
                        {net >= 0 ? `+ ${formatRupiah(net)}` : `- ${formatRupiah(Math.abs(net))}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Catatan & Kolom Tanda Tangan */}
        <footer className="print-section mt-7 pt-3.5 border-t border-[#111111]">
          <p className="text-[11px] text-[#111111] leading-relaxed">
            Catatan: Laporan ini menyajikan rekapitulasi kas lingkungan secara agregat dan tidak menampilkan data pribadi atau rincian tunggakan per rumah. Pertanyaan atau klarifikasi dapat disampaikan melalui pengurus RT.
          </p>
          <div className="mt-6 grid grid-cols-2 gap-8 text-xs text-center">
            <div>
              <p>Mengetahui,</p>
              <p className="font-semibold">Ketua {tenantName}</p>
              <div className="mt-14 mx-auto w-44 border-t border-[#111111] pt-1 text-[11px]">
                ( ........................................ )
              </div>
            </div>
            <div>
              <p>Disusun oleh,</p>
              <p className="font-semibold">Bendahara {tenantName}</p>
              <div className="mt-14 mx-auto w-44 border-t border-[#111111] pt-1 text-[11px]">
                ( ........................................ )
              </div>
            </div>
          </div>
        </footer>
      </section>

      {/* ==================================================================== */}
      {/* SCREEN DASHBOARD VIEW (Hidden when Printing or Print Preview Active) */}
      {/* ==================================================================== */}
      {!printPreview && (
        <div className="no-print space-y-6">
          {/* Summary Banner */}
          <div className="rukunin-stagger-item rukunin-stagger-1 rukunin-card-interactive rukunin-card-finance rukunin-motif-finance rounded-2xl border bg-white p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div>
              <p className="text-xs text-[#64748B]">Saldo Akhir Gabungan</p>
              <div className="mt-1 text-2xl font-bold text-[#173C35]">
                <AnimatedMoneyDisplay amount={report.totalBalance} />
              </div>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Akumulasi Pemasukan</p>
              <div className="mt-1 text-2xl font-bold text-[#2E765D]">
                <AnimatedMoneyDisplay amount={report.totalIncome} />
              </div>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Akumulasi Pengeluaran</p>
              <div className="mt-1 text-2xl font-bold text-[#DC2626]">
                <AnimatedMoneyDisplay amount={report.totalExpense} />
              </div>
            </div>
          </div>

          {/* Breakdown Table by Cash Account */}
          <div className="rukunin-stagger-item rukunin-stagger-2 rukunin-table-wrap">
            <div className="px-5 py-4 border-b border-[#DCE4E0]">
              <h2 className="text-sm font-semibold text-[#1F2937]">
                Rekapitulasi per Akun Kas (Laporan Publik Aman Privasi)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="rukunin-table min-w-[640px]">
                <thead>
                  <tr>
                    <th>Nama Akun Kas</th>
                    <th className="w-[140px] text-right">Saldo Awal</th>
                    <th className="w-[140px] text-right">Pemasukan</th>
                    <th className="w-[140px] text-right">Pengeluaran</th>
                    <th className="w-[150px] text-right">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody>
                  {report.cashAccounts.map((acc) => (
                    <tr key={acc.id}>
                      <td className="font-semibold text-[#173C35]">{acc.name}</td>
                      <td className="text-right text-[#52605A] whitespace-nowrap">
                        <MoneyDisplay amount={acc.openingBalance} />
                      </td>
                      <td className="text-right text-[#2E765D] font-medium whitespace-nowrap">
                        <MoneyDisplay amount={acc.totalIncome} />
                      </td>
                      <td className="text-right text-[#DC2626] font-medium whitespace-nowrap">
                        <MoneyDisplay amount={acc.totalExpense} />
                      </td>
                      <td className="text-right font-bold text-[#173C35] whitespace-nowrap">
                        <MoneyDisplay amount={acc.currentBalance} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Realization + Chart (Clean surface without overlapping decorative motif) */}
          <div className="rukunin-stagger-item rukunin-stagger-3 grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rukunin-card-interactive rukunin-card-stat rounded-2xl border bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm sm:text-base font-bold text-[#173C35]">Realisasi Penagihan Iuran</h2>
                <span className="rounded-full bg-[#E8F4EE] px-2.5 py-0.5 text-xs font-bold font-mono-tabular text-[#2E765D]">{pct}%</span>
              </div>
              <div className="h-3 w-full rounded-full bg-[#E5EEE9] overflow-hidden">
                <div
                  className="h-full bg-[#2E8B6E] rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between py-2 border-b border-[#E8EFEA]">
                  <span className="text-[#52605A]">Total Tagihan Terbit</span>
                  <MoneyDisplay amount={report.invoiceStats.totalBilled} className="font-semibold text-[#173C35]" />
                </div>
                <div className="flex justify-between py-2 border-b border-[#E8EFEA]">
                  <span className="text-[#52605A]">Sudah Terkumpul</span>
                  <MoneyDisplay amount={report.invoiceStats.totalCollected} className="font-semibold text-[#2E765D]" />
                </div>
                <div className="flex justify-between py-2 border-b border-[#E8EFEA]">
                  <span className="text-[#52605A]">Sisa Tunggakan</span>
                  <MoneyDisplay amount={report.invoiceStats.totalOutstanding} className="font-semibold text-[#DC2626]" />
                </div>
                <div className="pt-1 grid grid-cols-2 gap-2 text-xs text-[#475569]">
                  <div>Lunas: <strong className="font-mono-tabular text-[#173C35]">{report.invoiceStats.paidCount}</strong></div>
                  <div>Sebagian: <strong className="font-mono-tabular text-[#173C35]">{report.invoiceStats.partialCount}</strong></div>
                  <div>Belum Bayar: <strong className="font-mono-tabular text-[#173C35]">{report.invoiceStats.unpaidCount}</strong></div>
                  <div>Terlambat: <strong className="font-mono-tabular text-[#DC2626]">{report.invoiceStats.overdueCount}</strong></div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 rukunin-card-finance rounded-2xl border bg-white p-5 sm:p-6 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-bold text-[#173C35]">Grafik Pemasukan vs Pengeluaran</h2>
                <div className="flex items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F2937]">
                    <span className="w-3 h-3 rounded-xs bg-[#2E8B6E] inline-block" />
                    Pemasukan
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#1F2937]">
                    <span className="w-3 h-3 rounded-xs bg-[#DC5A5A] inline-block" />
                    Pengeluaran
                  </span>
                </div>
              </div>
              <div className="rukunin-chart-surface h-64 w-full rounded-xl border border-[#E2ECE7] bg-white p-2 sm:p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.monthlyCashflow} margin={{ top: 10, right: 12, left: 4, bottom: 2 }} barGap={6}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid, #E2E8F0)" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: 'var(--chart-tick, #475569)', fontWeight: 600 }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'var(--chart-tick, #475569)', fontWeight: 500 }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                      tickFormatter={(v) => {
                        const n = Number(v);
                        if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}jt`;
                        return `${Math.round(n / 1000)}rb`;
                      }}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(46, 139, 110, 0.08)' }}
                      formatter={(value) => formatRupiah(Number(value ?? 0))}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid var(--border-strong)',
                        backgroundColor: 'var(--surface-card)',
                        color: 'var(--chart-tooltip-text, #1F2937)',
                        boxShadow: 'var(--shadow-card-hover)',
                        fontSize: '12px',
                        fontWeight: 600,
                      }}
                      labelStyle={{ color: 'var(--chart-tooltip-text, #173C35)', fontWeight: 700, marginBottom: '4px' }}
                    />
                    <Bar dataKey="pemasukan" name="Pemasukan" fill="#2E8B6E" maxBarSize={34} radius={[6, 6, 0, 0]} />
                    <Bar dataKey="pengeluaran" name="Pengeluaran" fill="#DC5A5A" maxBarSize={34} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
