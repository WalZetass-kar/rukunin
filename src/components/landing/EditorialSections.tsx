import React from 'react';
import { MotionCard, WordRevealTitle } from './MotionPrimitives.tsx';

const PROBLEM_SOLUTIONS = [
  {
    problemTitle: 'Pencatatan manual tersebar di buku tulis dan grup chat',
    problemDetail:
      'Catatan pengeluaran bendahara, kuitansi kertas, dan rekap iuran mudah terselip saat pergantian pengurus.',
    solutionTitle: 'Buku kas digital permanen berbasis aturan saldo',
    solutionDetail:
      'Setiap pemasukan dan pengeluaran masuk ke buku kas masing-masing beserta tanggal, pelaksana, dan bukti transaksi.',
  },
  {
    problemTitle: 'Tagihan bulanan sulit dipantau siapa yang belum lunas',
    problemDetail:
      'Pengurus harus mengecek spreadsheet satu per satu dan menanyakan konfirmasi ulang lewat pesan pribadi.',
    solutionTitle: 'Tagihan terbit per rumah tangga tanpa duplikasi periode',
    solutionDetail:
      'Status tiap rumah tercatat sebagai Belum Dibayar, Dibayar Sebagian, Terlambat, atau Lunas.',
  },
  {
    problemTitle: 'Riwayat pembayaran warga tidak terstruktur',
    problemDetail:
      'Bukti transfer di grup obrolan sering tenggelam dan sulit dicocokkan dengan periode tagihan tertentu.',
    solutionTitle: 'Alokasi tagihan terverifikasi dengan bukti foto dan QRIS',
    solutionDetail:
      'Warga melunasi via QRIS RT, transfer bank, atau tunai petugas, lalu bendahara memverifikasi satu klik.',
  },
  {
    problemTitle: 'Laporan kas bulanan memakan waktu lama saat disusun',
    problemDetail:
      'Menghitung saldo akhir per pos dana seperti sampah, ronda, dan sosial sebelum rapat sering butuh berjam-jam.',
    solutionTitle: 'Rekap otomatis dengan format cetak A4 siap dibagikan',
    solutionDetail:
      'RuangRT merangkum pemasukan, pengeluaran, dan saldo akhir tiap buku kas secara langsung maupun dalam CSV.',
  },
];

const WORKFLOW_STAGES = [
  {
    clause: 'Pertama, daftarkan lingkungan.',
    detail: 'Buat ruang kerja RT atau RW, isi nama wilayah serta batas persetujuan pengeluaran Ketua RT.',
    gridClass: 'lg:col-start-1 lg:col-span-6',
  },
  {
    clause: 'Lalu, tambahkan data warga.',
    detail: 'Catat daftar nomor rumah dan kepala keluarga, atau bagikan undangan agar warga terhubung mandiri.',
    gridClass: 'lg:col-start-6 lg:col-span-7',
  },
  {
    clause: 'Atur tagihan dan iuran.',
    detail: 'Tetapkan pos Kebersihan, Ronda, atau Sosial serta buku kas tujuannya sebelum menerbitkan tagihan.',
    gridClass: 'lg:col-start-1 lg:col-span-6',
  },
  {
    clause: 'Pantau bayar dan laporan.',
    detail: 'Verifikasi bukti QRIS warga, catat pengeluaran kas, lalu cetak laporan keuangan transparan.',
    gridClass: 'lg:col-start-6 lg:col-span-7',
  },
];

export const EditorialSections: React.FC = () => {
  return (
    <>
      {/* 4. Problem and Solution */}
      <section id="masalah" aria-labelledby="masalah-heading" className="scroll-mt-20 py-20 lg:py-28 bg-[#F5F7F4]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-5">
              <WordRevealTitle
                as="h2"
                id="masalah-heading"
                text="Mengganti catatan buku manual."
                className="text-[clamp(1.65rem,3.2vw,2.6rem)] font-bold text-[#173C35] tracking-[-0.02em] leading-[1.12]"
              />
            </div>
            <div className="lg:col-span-7">
              <p className="text-base sm:text-lg text-[#202925] max-w-[56ch] leading-relaxed">
                Pengurus RT bekerja secara sukarela di sela kesibukan. RuangRT menata administrasi
                berulang agar serah terima tugas tetap jelas dan warga tenang.
              </p>
            </div>
          </div>

          <div className="space-y-8">
            {PROBLEM_SOLUTIONS.map((item, idx) => (
              <MotionCard
                key={item.problemTitle}
                delay={idx * 0.05}
                hoverLift={false}
                className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-start"
              >
                <div className="lg:col-span-5 space-y-2">
                  <h3 className="text-base sm:text-lg font-bold text-[#202925]">
                    {item.problemTitle}
                  </h3>
                  <p className="text-base text-[#3F4A45] max-w-[48ch] leading-relaxed">
                    {item.problemDetail}
                  </p>
                </div>

                <div className="lg:col-span-7 rounded-xl bg-white p-6 space-y-1.5">
                  <h4 className="text-base sm:text-lg font-bold text-[#173C35]">
                    {item.solutionTitle}
                  </h4>
                  <p className="text-base text-[#202925] max-w-[56ch] leading-relaxed">
                    {item.solutionDetail}
                  </p>
                </div>
              </MotionCard>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Main Features: Narrative + Real Cropped UI Fragments (Zero uniform icon cards) */}
      <section
        id="fitur"
        aria-labelledby="fitur-heading"
        className="scroll-mt-20 py-20 lg:py-28 bg-white"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-16 lg:space-y-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-5">
              <WordRevealTitle
                as="h2"
                id="fitur-heading"
                text="Enam modul inti lingkungan."
                className="text-[clamp(1.65rem,3.2vw,2.6rem)] font-bold text-[#173C35] tracking-[-0.02em] leading-[1.12]"
              />
            </div>
            <div className="lg:col-span-7">
              <p className="text-base sm:text-lg text-[#202925] max-w-[56ch] leading-relaxed">
                Setiap fitur mengikuti alur kerja nyata pengurus dan warga di Indonesia, mulai dari
                pendataan rumah hingga portal pembayaran berbasis ponsel.
              </p>
            </div>
          </div>

          {/* Editorial Spread 1: Pendataan Warga, Tagihan Iuran & Portal Warga + data-ui fragment */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-8">
              <MotionCard hoverLift={false} className="space-y-2">
                <h3 className="text-xl font-bold text-[#173C35]">Manajemen Warga & Rumah Tangga</h3>
                <p className="text-base text-[#202925] max-w-[56ch] leading-relaxed">
                  Pendataan disusun per unit rumah, kepala keluarga, serta status hunian. Riwayat tagihan
                  tetap utuh meski penghuni berganti atau beberapa anggota memantau dari aplikasi.
                </p>
              </MotionCard>

              <MotionCard delay={0.05} hoverLift={false} className="space-y-2">
                <h3 className="text-xl font-bold text-[#173C35]">Tagihan Iuran Terjadwal</h3>
                <p className="text-base text-[#202925] max-w-[56ch] leading-relaxed">
                  Terbitkan tagihan bulanan ke seluruh rumah berpenghuni dengan proteksi anti-duplikasi
                  periode dan dukungan cicilan sesuai kebijakan RT.
                </p>
              </MotionCard>

              <MotionCard delay={0.1} hoverLift={false} className="space-y-2">
                <h3 className="text-xl font-bold text-[#173C35]">Portal Warga Berbasis Mobile</h3>
                <p className="text-base text-[#202925] max-w-[56ch] leading-relaxed">
                  Warga memeriksa tagihan rumah sendiri, mengirim bukti transfer atau QRIS, membaca
                  pengumuman RT, serta memantau saldo kas lingkungan langsung dari ponsel.
                </p>
              </MotionCard>
            </div>

            <div className="lg:col-span-7">
              <MotionCard delay={0.08} className="rounded-xl bg-[#F5F7F4] p-4 sm:p-6">
                <div
                  data-ui="true"
                  className="rounded-lg border border-[#CBD5E1] bg-white overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAF8] flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-[#173C35]">Warga, Tagihan & Portal Rumah</span>
                    <span className="text-[#3F4A45] tabular-nums">Des 2026</span>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="rounded-lg bg-[#F5F7F4] p-3.5 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-bold text-[#202925]">Blok B-03 · Dewi Lestari</p>
                        <p className="text-[13px] text-[#3F4A45]">Dihuni · 3 tagihan aktif Des 2026</p>
                      </div>
                      <span className="font-bold text-[#173C35] tabular-nums">Rp 100.000</span>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] p-3.5 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-bold text-[#202925]">Blok B-04 · Yusuf Pratama</p>
                        <p className="text-[13px] text-[#3F4A45]">Dihuni · Iuran Kebersihan & Ronda</p>
                      </div>
                      <span className="font-bold text-[#B45309] tabular-nums">Terlambat</span>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] p-3.5 flex items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-bold text-[#202925]">Blok A-02 · Budi Santoso</p>
                        <p className="text-[13px] text-[#3F4A45]">Dihuni · Seluruh iuran periode lunas</p>
                      </div>
                      <span className="font-semibold text-[#2E765D] tabular-nums">Lunas</span>
                    </div>
                  </div>
                </div>
              </MotionCard>
            </div>
          </div>

          {/* Editorial Spread 2: Buku Kas, Pembayaran QRIS & Laporan Transparansi + data-ui fragment */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-5 order-2 lg:order-1">
              <MotionCard delay={0.08} className="rounded-xl bg-[#EAEFEA] p-4 sm:p-6">
                <div
                  data-ui="true"
                  className="rounded-lg border border-[#CBD5E1] bg-white overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#173C35] text-white flex items-center justify-between text-[13px]">
                    <span className="font-semibold">Buku Kas Terpisah & QRIS RT</span>
                    <span className="tabular-nums text-white/85">DANA Bisnis · BCA</span>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="grid grid-cols-3 gap-2.5 text-[13px]">
                      <div className="rounded-md bg-[#F5F7F4] p-3">
                        <span className="text-[#3F4A45] block">Kas Kebersihan</span>
                        <span className="font-bold text-[#173C35] tabular-nums">Rp 6.850.000</span>
                      </div>
                      <div className="rounded-md bg-[#F5F7F4] p-3">
                        <span className="text-[#3F4A45] block">Kas Ronda</span>
                        <span className="font-bold text-[#173C35] tabular-nums">Rp 7.420.000</span>
                      </div>
                      <div className="rounded-md bg-[#F5F7F4] p-3">
                        <span className="text-[#3F4A45] block">Kas Sosial</span>
                        <span className="font-bold text-[#173C35] tabular-nums">Rp 4.180.000</span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] p-3.5 flex items-center justify-between gap-3 text-[13px]">
                      <div>
                        <p className="font-semibold text-[#202925]">Konfirmasi QRIS · Blok B-03</p>
                        <p className="text-[#3F4A45]">Foto struk terlampir · Siap verifikasi bendahara</p>
                      </div>
                      <span className="rounded bg-[#173C35] text-white px-2.5 py-1 font-semibold">
                        Verifikasi
                      </span>
                    </div>
                    <div className="rounded-lg bg-[#F5F7F4] p-3 flex items-center justify-between text-[13px] text-[#202925]">
                      <span>Laporan Kas A4 Siap Cetak</span>
                      <span className="font-semibold text-[#173C35]">Ekspor CSV & PDF</span>
                    </div>
                  </div>
                </div>
              </MotionCard>
            </div>

            <div className="lg:col-span-7 order-1 lg:order-2 space-y-8">
              <MotionCard hoverLift={false} className="space-y-2">
                <h3 className="text-xl font-bold text-[#173C35]">Buku Kas Terpisah</h3>
                <p className="text-base text-[#202925] max-w-[56ch] leading-relaxed">
                  Pisahkan saldo sesuai peruntukan seperti Kas Kebersihan, Kas Ronda, dan Kas Sosial
                  agar pengeluaran satu pos tidak memakan dana pos lainnya.
                </p>
              </MotionCard>

              <MotionCard delay={0.05} hoverLift={false} className="space-y-2">
                <h3 className="text-xl font-bold text-[#173C35]">Pembayaran Tunai, Transfer & QRIS</h3>
                <p className="text-base text-[#202925] max-w-[56ch] leading-relaxed">
                  Bendahara mengunggah gambar QRIS resmi RT beserta rekening tujuan. Warga cukup memindai
                  dan melampirkan bukti pembayaran, sementara pembayaran tunai tetap dapat dicatat petugas.
                </p>
              </MotionCard>

              <MotionCard delay={0.1} hoverLift={false} className="space-y-2">
                <h3 className="text-xl font-bold text-[#173C35]">Laporan Transparansi</h3>
                <p className="text-base text-[#202925] max-w-[56ch] leading-relaxed">
                  Rekap arus kas bulanan tersusun otomatis per akun kas dan kategori pengeluaran, lengkap
                  dengan mode cetak A4 hitam-putih presisi untuk papan pengumuman warga.
                </p>
              </MotionCard>
            </div>
          </div>
        </div>
      </section>

      {/* 6. How It Works: Editorial staircase stages ("Lines that step across") */}
      <section
        id="cara-kerja"
        aria-labelledby="cara-kerja-heading"
        className="scroll-mt-20 py-20 lg:py-28 bg-[#EAEFEA]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-5">
              <WordRevealTitle
                as="h2"
                id="cara-kerja-heading"
                text="Mulai dalam empat langkah."
                className="text-[clamp(1.65rem,3.2vw,2.6rem)] font-bold text-[#173C35] tracking-[-0.02em] leading-[1.12]"
              />
            </div>
            <div className="lg:col-span-7">
              <p className="text-base sm:text-lg text-[#202925] max-w-[54ch] leading-relaxed">
                Tidak membutuhkan keahlian akuntansi khusus, karena urutan kerja mengikuti kebiasaan
                administrasi pengurus lingkungan.
              </p>
            </div>
          </div>

          <ol className="grid grid-cols-1 lg:grid-cols-12 gap-y-10 lg:gap-y-12">
            {WORKFLOW_STAGES.map((stage, idx) => (
              <li key={stage.clause} className={stage.gridClass}>
                <MotionCard
                  delay={idx * 0.06}
                  hoverLift={false}
                  className="space-y-2.5"
                >
                  <h3 className="text-[clamp(1.4rem,2.6vw,2.15rem)] font-bold text-[#173C35] tracking-[-0.02em] leading-[1.12]">
                    {stage.clause}
                  </h3>
                  <p className="text-base sm:text-[17px] text-[#202925] max-w-[46ch] leading-relaxed">
                    {stage.detail}
                  </p>
                </MotionCard>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
};
