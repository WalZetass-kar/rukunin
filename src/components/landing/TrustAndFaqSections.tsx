import React, { useState } from 'react';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { RukuninLogo } from '../RukuninLogo.tsx';
import { MotionCard, WordRevealTitle } from './MotionPrimitives.tsx';

interface FooterActionsProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
  onOpenDemo: () => void;
}

const SIAGA_MODULES = [
  {
    name: 'Walkie-talkie',
    emergency: false,
    desc: 'Saluran suara push-to-talk untuk koordinasi cepat antar petugas ronda dan pengurus RT.',
  },
  {
    name: 'SOS Darurat',
    emergency: true,
    desc: 'Pemicu peringatan darurat yang mengirim tanda bahaya ke grup lingkungan agar segera ditindaklanjuti.',
  },
  {
    name: 'Chat Lingkungan',
    emergency: false,
    desc: 'Kanal pesan teks antar anggota grup siaga dengan antrean pengiriman saat koneksi melemah.',
  },
  {
    name: 'Berbagi Lokasi',
    emergency: false,
    desc: 'Berbagi titik koordinat sementara selama patroli ronda atau saat melaporkan insiden di sekitar blok.',
  },
  {
    name: 'Status Keselamatan',
    emergency: false,
    desc: 'Penanda kondisi warga (Aman, Butuh Bantuan, atau Terluka) saat terjadi bencana atau gangguan wilayah.',
  },
  {
    name: 'Bridge / Relay',
    emergency: false,
    desc: 'Rencana dukungan node perantara lokal agar informasi darurat tetap dapat diteruskan saat sinyal seluler melemah.',
  },
];

const SECURITY_PILLARS = [
  {
    title: 'Isolasi data antar-RT',
    desc: 'Setiap lingkungan RT/RW memiliki batas ruang kerja terpisah di server sehingga data warga, tagihan, dan buku kas tidak bercampur dengan lingkungan lain.',
  },
  {
    title: 'Hak akses berdasarkan role',
    desc: 'Ketua RT, Bendahara, Staf/Petugas, dan Warga memiliki kewenangan yang dibatasi jelas. Pengeluaran di atas nominal tertentu otomatis memerlukan persetujuan Ketua RT.',
  },
  {
    title: 'Riwayat aktivitas tercatat',
    desc: 'Setiap perubahan kebijakan, pembuatan undangan, pengubahan peran pengurus, hingga verifikasi pembayaran terekam beserta waktu dan pelakunya.',
  },
  {
    title: 'Koreksi transaksi dengan jejak audit',
    desc: 'Pembukuan terposting tidak bisa dihapus permanen. Jika terjadi kekeliruan input, perbaikan dicatat melalui entri reversal atau pembatalan beralasan.',
  },
  {
    title: 'Privasi data warga terlindungi',
    desc: 'Di Portal Warga, tetangga hanya melihat total saldo kas lingkungan secara agregat, bukan nomor kontak pribadi maupun status tunggakan rumah warga lainnya.',
  },
];

const FAQ_ITEMS = [
  {
    id: 'daftar-rt',
    question: 'Bagaimana cara mendaftarkan lingkungan RT?',
    answer:
      'Klik tombol "Mulai Kelola RT" lalu buat akun dengan email atau Google. Setelah masuk, pilih pendaftaran lingkungan RT/RW baru, isi nama wilayah beserta pengaturan dasar, dan buku kas awal siap digunakan.',
  },
  {
    id: 'tambah-warga',
    question: 'Bagaimana cara menambahkan data warga?',
    answer:
      'Pengurus dapat menambahkan unit rumah dan nama kepala keluarga langsung melalui menu Warga & Rumah, atau membuat kode undangan resmi di Pengaturan agar warga mendaftar mandiri.',
  },
  {
    id: 'atur-iuran',
    question: 'Bagaimana cara mengatur jenis dan nominal iuran?',
    answer:
      'Masuk ke Pengaturan bagian Jenis Iuran. Anda dapat membuat beberapa pos iuran terpisah seperti Iuran Kebersihan, Ronda, atau Kas Sosial beserta nominal default dan buku kas tujuannya.',
  },
  {
    id: 'bayar-tunai',
    question: 'Bagaimana cara mencatat pembayaran tunai warga?',
    answer:
      'Jika warga membayar tunai langsung ke petugas atau bendahara, pengurus membuka menu Pembayaran lalu memilih Catat Pembayaran, pilih rumah dan tagihan terkait, lalu atur metode Tunai.',
  },
  {
    id: 'akses-laporan',
    question: 'Siapa saja yang dapat melihat laporan keuangan?',
    answer:
      'Ketua RT, Bendahara, dan Staf melihat laporan lengkap, mencetak PDF atau kertas A4, serta mengekspor CSV. Warga melihat ringkasan saldo kas masuk, keluar, dan saldo akhir lingkungan.',
  },
  {
    id: 'warga-wajib-app',
    question: 'Apakah semua warga wajib menggunakan aplikasi?',
    answer:
      'Tidak. Pengurus tetap dapat mendata seluruh rumah dan mencatat pembayaran tunai maupun transfer atas nama warga yang tidak memasang aplikasi, sementara warga aktif bisa membayar lewat QRIS dari ponsel.',
  },
];

export const TrustAndFaqSections: React.FC<FooterActionsProps> = ({
  onOpenAuth,
  onOpenDemo,
}) => {
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  return (
    <>
      {/* 7. RuangRT Siaga: Marked clearly as In Development / Coming Soon */}
      <section
        id="siaga"
        aria-labelledby="siaga-heading"
        className="scroll-mt-20 py-20 lg:py-28 bg-white"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-5">
            <WordRevealTitle
              as="h2"
              id="siaga-heading"
              text="RuangRT Siaga dalam pengembangan."
              className="text-[clamp(1.65rem,3.2vw,2.6rem)] font-bold text-[#173C35] tracking-[-0.02em] leading-[1.12]"
            />
            <p className="text-base sm:text-lg text-[#202925] max-w-[54ch] leading-relaxed">
              Selain tata kelola iuran dan kas, RuangRT sedang menyiapkan modul koordinasi keamanan
              lingkungan. Seluruh fitur RuangRT Siaga berikut masih dikembangkan dan belum diklaim siap
              sebagai sistem darurat penuh.
            </p>
            <p className="inline-block rounded-md bg-[#FEF2F2] px-3 py-1.5 text-sm font-semibold text-[#991B1B]">
              Status modul: Pengembangan · Segera hadir
            </p>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {SIAGA_MODULES.map((mod, idx) => (
              <MotionCard
                key={mod.name}
                delay={idx * 0.04}
                hoverLift={false}
                className={
                  mod.emergency
                    ? 'rukunin-card-emergency rukunin-motif-alert rounded-2xl border p-5'
                    : 'rukunin-card-interactive rukunin-card-feature rukunin-motif-siaga rounded-2xl border bg-white p-5'
                }
              >
                <h3
                  className={`text-base font-bold tracking-tight ${
                    mod.emergency ? 'text-[#991B1B]' : 'text-[#173C35]'
                  }`}
                >
                  {mod.name}
                </h3>
                <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                  {mod.desc}
                </p>
              </MotionCard>
            ))}
          </div>
        </div>
      </section>

      {/* 8. Security and Transparency */}
      <section
        id="transparansi"
        aria-labelledby="transparansi-heading"
        className="scroll-mt-20 py-20 lg:py-28 bg-[#F5F7F4]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-5">
            <WordRevealTitle
              as="h2"
              id="transparansi-heading"
              text="Setiap rupiah memiliki jejak audit."
              className="text-[clamp(1.65rem,3.2vw,2.6rem)] font-bold text-[#173C35] tracking-[-0.02em] leading-[1.12]"
            />
            <p className="text-base sm:text-lg text-[#202925] max-w-[54ch] leading-relaxed">
              Kepercayaan warga bertumpu pada keterbukaan buku kas sekaligus kehati-hatian dalam
              menjaga data pribadi keluarga di lingkungan.
            </p>

            {/* Concrete cropped UI fragment for Audit Log */}
            <MotionCard delay={0.08} className="pt-2">
              <div
                data-ui="true"
                className="rounded-xl border border-[#CBD5E1] bg-white overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#173C35] text-white flex items-center justify-between text-[13px]">
                  <span className="font-semibold inline-flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#A7F3D0]" aria-hidden="true" />
                    Contoh Catatan Log Audit
                  </span>
                  <span className="tabular-nums text-white/85">12 Des 2026</span>
                </div>
                <div className="p-4 space-y-2 text-[13px] text-[#202925] tabular-nums">
                  <p>
                    <strong className="text-[#173C35]">Aksi:</strong> payment.verified (oleh Bendahara RT)
                  </p>
                  <p>
                    <strong className="text-[#173C35]">Objek:</strong> Tagihan Blok B-03 · Rp 85.000 via QRIS
                  </p>
                  <p>
                    <strong className="text-[#173C35]">Posting:</strong> Kas Kebersihan &amp; Kas Ronda
                  </p>
                </div>
              </div>
            </MotionCard>
          </div>

          <div id="keamanan" className="scroll-mt-24 lg:col-span-7">
            <MotionCard
              delay={0.05}
              hoverLift={false}
              className="rounded-xl bg-white p-6 sm:p-8 space-y-7"
            >
              {SECURITY_PILLARS.map((item) => (
                <div key={item.title} className="space-y-1.5">
                  <h3 className="text-lg font-bold text-[#173C35]">{item.title}</h3>
                  <p className="text-base text-[#202925] max-w-[56ch] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </MotionCard>
          </div>
        </div>
      </section>

      {/* 9. FAQ: Full-bleed band per question with alternating flat surface tones */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="scroll-mt-20 pt-20 lg:pt-24 bg-white"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 pb-10">
          <div className="max-w-2xl">
            <WordRevealTitle
              as="h2"
              id="faq-heading"
              text="Pertanyaan pengurus dan warga."
              className="text-[clamp(1.65rem,3.2vw,2.6rem)] font-bold text-[#173C35] tracking-[-0.02em] leading-[1.12]"
            />
          </div>
        </div>

        <div className="w-full">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqId === item.id;
            const panelId = `faq-panel-${item.id}`;
            const btnId = `faq-button-${item.id}`;
            const bandBg = idx % 2 === 0 ? 'bg-[#F5F7F4]' : 'bg-[#EAEFEA]';
            return (
              <div key={item.id} className={`${bandBg} w-full`}>
                <div className="max-w-7xl mx-auto px-5 sm:px-8">
                  <h3>
                    <button
                      id={btnId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                      className="w-full py-6 text-left flex items-center justify-between gap-4 text-base sm:text-lg font-bold text-[#173C35] hover:text-[#2E765D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2E765D]/40 transition-colors"
                    >
                      <span>{item.question}</span>
                      <ChevronDown
                        className={`w-5 h-5 shrink-0 text-[#173C35] transition-transform duration-150 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </h3>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        id={panelId}
                        role="region"
                        aria-labelledby={btnId}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: 'easeOut' }}
                        className="overflow-hidden"
                      >
                        <div className="pb-6 pr-8 text-base text-[#202925] max-w-[62ch] leading-relaxed">
                          {item.answer}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 10. Minimalist Footer */}
      <footer className="bg-[#173C35] text-white">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-md space-y-3">
              <RukuninLogo variant="dark" />
              <p className="text-base text-white/90 leading-relaxed">
                Platform administrasi dan tata kelola kas lingkungan RT/RW yang tertata bagi pengurus
                dan transparan bagi warga.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="min-h-[44px] px-5 rounded-lg bg-[#2E765D] hover:bg-[#358569] text-white text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 transition-colors whitespace-nowrap"
              >
                Mulai Kelola RT
              </button>
              <button
                type="button"
                onClick={onOpenDemo}
                className="min-h-[44px] px-5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 transition-colors whitespace-nowrap"
              >
                Lihat Demo
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="min-h-[44px] px-4 rounded-lg text-white hover:underline underline-offset-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 whitespace-nowrap"
              >
                Masuk Aplikasi
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm text-white/90">
            <nav aria-label="Navigasi footer" className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <a href="#showcase" className="hover:text-white hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded">
                Pratinjau Produk
              </a>
              <a href="#fitur" className="hover:text-white hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded">
                Fitur
              </a>
              <a href="#cara-kerja" className="hover:text-white hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded">
                Cara Kerja
              </a>
              <a href="#siaga" className="hover:text-white hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded">
                RuangRT Siaga
              </a>
              <a href="#transparansi" className="hover:text-white hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded">
                Transparansi
              </a>
              <a href="#keamanan" className="hover:text-white hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded">
                Keamanan
              </a>
              <a href="#faq" className="hover:text-white hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded">
                FAQ
              </a>
            </nav>
            <div className="flex flex-col sm:items-end gap-1 text-white/85">
              <p>RuangRT · Zona Waktu Asia/Jakarta · Mata Uang IDR</p>
              <p className="text-xs text-white/80">
                Developer By{' '}
                <a
                  href="https://www.mihwalmaulana.my.id/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#A7F3D0] hover:text-white underline underline-offset-4 transition-colors"
                >
                  WalZetass-Kar
                </a>
              </p>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
};
