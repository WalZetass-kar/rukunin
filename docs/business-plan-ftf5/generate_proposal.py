#!/usr/bin/env python3
"""
Generator Proposal Business Plan RuangRT — Lomba Business Plan FTF Vol. 5 (UNILAK)
Menghasilkan berkas PDF (WeasyPrint, A4, Times New Roman 12pt, spasi 1,5) dan DOCX (python-docx)
dengan struktur identik sesuai standar Guide Book FTF Vol. 5.
"""

from pathlib import Path
import html as html_lib
import weasyprint
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent.parent
ASSETS = ROOT / "assets"
MOCKUPS = REPO / "public" / "assets" / "app-mockups"

LP3I_LOGO = ASSETS / "lp3i-logo.png"
WEB_HERO = ASSETS / "web-hero.png"
SCREEN_BERANDA = MOCKUPS / "screen-2-beranda.jpg"
SCREEN_PETA = MOCKUPS / "screen-1-peta.jpg"
SCREEN_SIAGA = MOCKUPS / "screen-3-siaga.jpg"

PDF_OUT = ROOT / "RuangRT_PoliteknikLP3IPekanbaru_RuangRT.pdf"
DOCX_OUT = ROOT / "RuangRT_PoliteknikLP3IPekanbaru_RuangRT.docx"

TEAM_MEMBERS = [
    ("1.", "M Ihwal Maulana (Ketua)", "202522007", "Lead Product & Full-Stack Architect",
     "Arsitektur Express/PostgreSQL multi-tenant, Buku Kas & Reversal Audit, RuangRT Siaga WebSocket PTT/SOS, integrasi Web & Aplikasi Android"),
    ("2.", "Galang Febrian", "202522008", "Security, Siaga & Community Lead",
     "Sistem RuangRT Siaga (Walkie-Talkie PTT, SOS Darurat, Radar Lokasi), Jadwal Piket Ronda & Check-In Petugas, Buku Tamu 1×24 Jam"),
    ("3.", "Ezzar Muhammad Akbar Firdaus", "202522001", "Finance, Governance & Analytics Lead",
     "Manajemen Iuran & QRIS RT, Pembukuan Kas & Laporan PDF/CSV, Voting Musyawarah 1-Rumah-1-Suara, Inventaris Aset & Arsip Backup RT"),
    ("4.", "M Iqbal Maulana", "202522026", "GIS Mapping & Public Services Lead",
     "Peta Rumah Warga per RT (Leaflet/OpenStreetMap), Layanan Surat Pengantar PDF A4 + QR Verifikasi + TTD Digital, Portal Lapor Warga"),
]

INNOVATIONS_TABLE = [
    ("1. Buku Kas Transparan, Iuran QRIS & Audit Reversal",
     "Pencatatan tagihan iuran rutin, unggah bukti bayar/QRIS per rumah, verifikasi bendahara, buku besar append-only dengan mekanisme koreksi reversal ber-alasan, serta laporan keuangan siap cetak.",
     "Membangun kepercayaan penuh warga RT/RW di Riau terhadap pengelolaan kas lingkungan dan memutus celah pencatatan manual yang rawan hilang atau selisih."),
    ("2. RuangRT Siaga (Walkie-Talkie PTT, SOS & Radar)",
     "Kanal komunikasi suara half-duplex Push-to-Talk dengan acoustic echo cancellation, tombol SOS darurat berjadwal aman, serta radar lokasi siaga real-time berbasis WebSocket.",
     "Mempercepat koordinasi keamanan lingkungan saat darurat (kebakaran, pencurian, banjir lokal, atau keadaan medis) tanpa harus mengetik panjang di grup chat."),
    ("3. Peta Rumah Warga per RT (Multi-Tenant Terisolasi)",
     "Pemetaan titik koordinat GPS setiap rumah warga pada peta interaktif OpenStreetMap/Leaflet, lengkap pencarian nama, blok, atau NIK yang terisolasi ketat per RT.",
     "Memudahkan pengurus RT baru, petugas ronda, maupun tim tanggap darurat menemukan alamat pasti rumah warga tanpa tertukar antar lingkungan RT."),
    ("4. Jadwal Piket Ronda & Check-In Lapangan",
     "Penyusunan jadwal giliran ronda mingguan/bulanan, tampilan khusus cetak tabel ronda (bersih tanpa elemen aplikasi), serta fitur check-in kehadiran petugas jaga malam.",
     "Menghidupkan kembali disiplin siskamling di perumahan Pekanbaru dan memberi kepastian jadwal piket langsung di ponsel masing-masing warga."),
    ("5. Surat Pengantar RT Digital (PDF A4, QR & TTD)",
     "Pengajuan surat pengantar privat (hanya terlihat pemohon & Ketua RT), penomoran otomatis format Romawi, tanda tangan digital kanvas/unggah, cetak PDF A4 resmi, dan kode QR verifikasi.",
     "Memangkas waktu tunggu pengurusan surat domisili/KTP/KK bagi warga pekerja sekaligus menjamin keaslian surat lewat verifikasi QR daring."),
    ("6. Lapor Warga, Buku Tamu 1×24 Jam & Inventaris RT",
     "Tiket pengaduan fasilitas lingkungan disertai foto & titik lokasi, pencatatan tamu menginap/pekerja 1×24 jam, serta katalog peminjaman tenda, kursi, dan peralatan milik RT.",
     "Menjadikan penanganan lampu jalan padam, drainase tersumbat, keamanan tamu pendatang, dan peminjaman aset RT terdokumentasi rapi."),
    ("7. Musyawarah Voting 1-Rumah-1-Suara & Arsip Backup",
     "Polling keputusan RT transparan (1 rumah = 1 suara, dapat memindahkan pilihan selama dibuka tanpa muat ulang) serta ekspor backup penuh JSON & CSV per modul.",
     "Mendorong partisipasi warga tanpa wajib hadir fisik rapat malam hari, sekaligus memudahkan serah terima data saat pergantian periode Ketua RT."),
]

TAM_SAM_SOM = [
    ("TAM\n(Total Addressable)",
     "1.870 desa/kelurahan di Provinsi Riau (271 kelurahan) & 3.081 RT di Kota Pekanbaru",
     "Data resmi BPS Provinsi Riau (1.870 wilayah setingkat desa/kelurahan di 12 kab/kota) serta BPS & Pemko Pekanbaru (15 kecamatan, 83 kelurahan, 763 RW, 3.081 RT dengan ±1,19 juta jiwa)."),
    ("SAM\n(Serviceable Available)",
     "±1.200 – 1.500 RT perkotaan & klaster perumahan di Kota Pekanbaru",
     "Asumsi konservatif 40%–50% dari 3.081 RT di Kota Pekanbaru merupakan kawasan perumahan/permukiman urban dengan adopsi smartphone tinggi (penetrasi internet 80,66%, APJII 2025) dan iuran kas aktif."),
    ("SOM (Tahun 1)\n(Serviceable Obtainable)",
     "65 RT Pro aktif (±3.250–5.200 kepala keluarga terhubung)",
     "Target realistis penetrasi ±4,3%–5,4% dari SAM di koridor perumahan padat Pekanbaru (Tampan/Tuah Madani, Marpoyan Damai, Bukit Raya, Rumbai, dan Tenayan Raya) melalui sosialisasi RW & komunitas."),
]

COMPETITORS = [
    ("Biaya bagi Warga & RT Dasar", "Gratis (paket dasar hingga 30 KK); Pro Rp49rb/RT/bln", "Berbayar per unit/paket khusus cluster", "Gratis", "Gratis"),
    ("Transparansi Kas, QRIS & Audit Reversal", "Terintegrasi + buku besar append-only & PDF", "Tersedia fokus iuran IPL/properti", "Manual ketik ulang/file terpisah", "Manual rawan selisih"),
    ("Walkie-Talkie PTT, SOS & Radar Siaga", "Tersedia real-time (Web & Android)", "Umumnya sebatas tombol panik dasar", "Tidak ada (terkubur chat)", "Tidak ada"),
    ("Peta Rumah Warga per RT & Jadwal Ronda", "Tersedia per RT terisolasi + check-in ronda", "Tidak menjadi fokus RT/RW konvensional", "Tidak ada", "Peta kertas / manual"),
    ("Surat Pengantar PDF A4 + QR + TTD Digital", "Tersedia privat (pemohon & Ketua RT)", "Jarang menyediakan surat pengantar RT", "Manual tulis/ketik ulang", "Manual datang ke rumah RT"),
    ("Voting 1-Rumah-1-Suara & Arsip Backup RT", "Tersedia + ekspor penuh JSON/CSV", "Terbatas fitur polling dasar", "Polling WA (rawan suara ganda per rumah)", "Rapat fisik saja"),
]

REVENUE_MODEL = [
    ("1. Langganan RT Pro", "Rp49.000 / bulan\n(atau Rp490.000/thn)",
     "Kapasitas rumah tanpa batas, RuangRT Siaga (Walkie-Talkie PTT & SOS), Peta Rumah Warga per RT, Surat Pengantar PDF+QR+TTD Digital, Jadwal Ronda, Voting, Inventaris, dan Backup Arsip JSON/CSV. Setara hanya ±Rp500–Rp1.000/KK/bulan dari kas RT."),
    ("2. Paket Onboarding & Digitalisasi RT", "Rp150.000 / RT\n(sekali bayar)",
     "Pendampingan input data awal rumah & warga, pemetaan titik koordinat GPS rumah warga di peta, konfigurasi QRIS kas RT, serta pelatihan singkat pengurus RT/RW secara langsung atau daring."),
    ("3. Mitra Banner UMKM Sekitar Lingkungan", "Rp150.000 / bulan",
     "Ruang promosi terkurasi pada kanal Kabar Lingkungan & beranda portal warga untuk usaha lokal terpercaya di sekitar perumahan Pekanbaru (depot air galon, gas LPG, servis AC, laundry, katering, dan Wi-Fi lokal)."),
]

ROADMAP = [
    ("Triwulan 1\n(Bulan 1–3)",
     "Peluncuran resmi aplikasi Android RuangRT di Google Play Store, uji coba & onboarding klaster perumahan percontohan di Kecamatan Tuah Madani (Panam) dan Marpoyan Damai.",
     "20+ RT terdaftar (gratis & Pro), 10 RT Pro aktif, 5 paket onboarding terjual, 1 mitra UMKM lokal."),
    ("Triwulan 2\n(Bulan 4–6)",
     "Ekspansi ke kawasan Bukit Raya, Tenayan Raya, dan Rumbai; kolaborasi sosialisasi dengan forum Ketua RW, kelurahan percontohan, dan pengelola perumahan bersubsidi/komersial Pekanbaru.",
     "55+ RT terdaftar, 25 RT Pro aktif (tercapai BEP operasional), 8 paket onboarding baru, 2 mitra UMKM."),
    ("Triwulan 3\n(Bulan 7–9 · Momentum 17 Agustus)",
     "Kampanye transparansi kas panitia HUT RI & musyawarah RT/RW serentak se-Pekanbaru; optimalisasi fitur Voting, Inventaris Aset, dan Surat Pengantar QR.",
     "95+ RT terdaftar, 45 RT Pro aktif, 10 paket onboarding baru, 4 mitra UMKM lokal, balik modal penuh (Payback)."),
    ("Triwulan 4\n(Bulan 10–12 · Tutup Buku Tahunan)",
     "Kampanye laporan tutup buku kas tahunan RT siap cetak & serah terima arsip backup pengurus; uji coba perluasan ke kota penyangga Riau (Kampar, Siak, Dumai, dan Pelalawan).",
     "130+ RT terdaftar, 65 RT Pro aktif, 10 paket onboarding baru, 5 mitra UMKM lokal, arus kas kumulatif surplus kuat."),
]

CAPEX = [
    ("1", "Sewa Server Produksi & Domain ruangrt.walworks.my.id (1 tahun)", "Infrastruktur server mandiri (Express.js, PostgreSQL, WebSocket Siaga)", "Rp1.800.000"),
    ("2", "Registrasi Akun Google Play Console (one-time)", "Distribusi resmi aplikasi Android RuangRT untuk pengurus & warga", "Rp400.000"),
    ("3", "Materi Sosialisasi Pengurus RT/RW & Pos Ronda Pekanbaru", "Brosur panduan pengurus, stiker QR pos ronda/tamu, dan promosi lokal", "Rp1.100.000"),
    ("4", "Operasional Kunjungan & Pendampingan RT Awal", "Transportasi sosialisasi & pemetaan perumahan di 5 kecamatan Pekanbaru", "Rp700.000"),
    ("5", "Dana Cadangan Operasional (Contingency)", "Cadangan pemeliharaan infrastruktur & kebutuhan operasional tak terduga", "Rp500.000"),
]

OPEX = [
    ("1", "Pemeliharaan Server, Database PostgreSQL, WebSocket & Backup", "Rp250.000", "Rp3.000.000"),
    ("2", "Layanan Domain, Push Notification, Peta & Pemeliharaan Android", "Rp150.000", "Rp1.800.000"),
    ("3", "Pemasaran Digital & Edukasi Pengurus RT (IG/TikTok/WA Pekanbaru)", "Rp300.000", "Rp3.600.000"),
    ("4", "Operasional Pendampingan Onboarding & Kunjungan Lapangan", "Rp250.000", "Rp3.000.000"),
]

PROJECTION = [
    ("Triwulan 1 (Bln 1–3)", "10", "Rp1.470.000", "Rp750.000", "Rp450.000", "Rp2.670.000", "Rp2.850.000", "-Rp180.000"),
    ("Triwulan 2 (Bln 4–6)", "25", "Rp3.675.000", "Rp1.200.000", "Rp900.000", "Rp5.775.000", "Rp2.850.000", "Rp2.925.000"),
    ("Triwulan 3 (Bln 7–9 · HUT RI)", "45", "Rp6.615.000", "Rp1.500.000", "Rp1.800.000", "Rp9.915.000", "Rp2.850.000", "Rp7.065.000"),
    ("Triwulan 4 (Bln 10–12)", "65", "Rp9.555.000", "Rp1.500.000", "Rp2.250.000", "Rp13.305.000", "Rp2.850.000", "Rp10.455.000"),
]

SOURCES = [
    "Badan Pusat Statistik (BPS) Kota Pekanbaru & Pemerintah Kota Pekanbaru. Kota Pekanbaru Dalam Angka — Pembagian Wilayah Administrasi Pemerintahan (15 Kecamatan, 83 Kelurahan, 763 RW, 3.081 RT) serta Data Kependudukan (±1.192.990 Jiwa). Diakses melalui pekanbarukota.bps.go.id dan pekanbaru.go.id.",
    "Badan Pusat Statistik (BPS) Provinsi Riau. Jumlah Wilayah Administrasi Pemerintahan Desa/Kelurahan Menurut Kabupaten/Kota di Provinsi Riau (1.870 Wilayah Setingkat Desa/Kelurahan termasuk 271 Kelurahan). Diakses melalui riau.bps.go.id dan bps.go.id.",
    "Asosiasi Penyelenggara Jasa Internet Indonesia (APJII). (2025). Survei Penetrasi Internet Indonesia 2025 (Penetrasi 80,66% / 229.428.417 Pengguna). Diakses melalui apjii.or.id.",
    "Dokumentasi Teknis & Observasi Lapangan Tim RuangRT (2026). Portal Web Produksi (https://ruangrt.walworks.my.id), Aplikasi Mobile Android RuangRT, Arsitektur Multi-Tenant PostgreSQL & RuangRT Siaga, serta Observasi Tata Kelola Lingkungan RT/RW di Kota Pekanbaru.",
]


def build_html() -> str:
    def esc(s: str) -> str:
        return html_lib.escape(s).replace("\n", "<br/>")

    def render_table(headers: list[str], rows: list[tuple], widths: list[str] | None = None,
                     total_row: list[tuple[str, int, str]] | None = None,
                     compact: bool = False, align_right_cols: set[int] | None = None) -> str:
        align_right_cols = align_right_cols or set()
        cls = "tbl tbl-compact" if compact else "tbl"
        col_html = ""
        if widths:
            col_html = "<colgroup>" + "".join(f'<col style="width:{w};"/>' for w in widths) + "</colgroup>"
        th_html = "".join(f"<th>{esc(h)}</th>" for h in headers)
        body_rows = []
        for row in rows:
            tds = []
            for idx, cell in enumerate(row):
                cls_td = ' class="num"' if idx in align_right_cols else ""
                tds.append(f"<td{cls_td}>{esc(cell)}</td>")
            body_rows.append("<tr>" + "".join(tds) + "</tr>")
        if total_row:
            tds = []
            for text, colspan, cls_name in total_row:
                cs = f' colspan="{colspan}"' if colspan > 1 else ""
                cl = f' class="{cls_name}"' if cls_name else ""
                tds.append(f"<td{cs}{cl}><strong>{esc(text)}</strong></td>")
            body_rows.append('<tr class="total-row">' + "".join(tds) + "</tr>")
        return f'<table class="{cls}">{col_html}<thead><tr>{th_html}</tr></thead><tbody>{"".join(body_rows)}</tbody></table>'

    t31 = render_table(
        ["Modul Inovasi", "Mekanisme Kerja di RuangRT", "Nilai Tambah bagi Warga & RT Riau"],
        INNOVATIONS_TABLE,
        widths=["24%", "41%", "35%"],
    )
    t41 = render_table(
        ["Tingkat Pasar", "Estimasi Ukuran", "Dasar Data & Asumsi Konservatif"],
        TAM_SAM_SOM,
        widths=["18%", "27%", "55%"],
    )
    t42 = render_table(
        ["Aspek Layanan", "RuangRT", "Aplikasi Cluster/IPL Umum", "Grup WA & Excel", "Buku Tulis Manual"],
        COMPETITORS,
        widths=["23%", "23%", "20%", "18%", "16%"],
        compact=True,
    )
    t51 = render_table(
        ["Sumber Pendapatan", "Skema Harga", "Manfaat yang Diterima Mitra"],
        REVENUE_MODEL,
        widths=["24%", "20%", "56%"],
    )
    t61 = render_table(
        ["Periode", "Fokus Operasional & Produk", "Target Capaian Terukur"],
        ROADMAP,
        widths=["18%", "46%", "36%"],
    )
    t71 = render_table(
        ["No", "Komponen Investasi Awal (CAPEX)", "Keterangan", "Nominal"],
        CAPEX,
        widths=["6%", "36%", "40%", "18%"],
        total_row=[("Total Kebutuhan Modal Awal (CAPEX)", 3, "right-bold"), ("Rp4.500.000", 1, "num")],
        align_right_cols={3},
    )
    t72 = render_table(
        ["No", "Komponen Biaya Operasional Rutin (OPEX)", "Per Bulan", "Per Tahun (12 Bln)"],
        OPEX,
        widths=["6%", "56%", "18%", "20%"],
        total_row=[("Total Biaya Operasional (OPEX)", 2, "right-bold"), ("Rp950.000", 1, "num"), ("Rp11.400.000", 1, "num")],
        align_right_cols={2, 3},
    )
    t73 = render_table(
        ["Periode", "RT Pro", "Langganan", "Onboarding", "UMKM", "Omzet", "OPEX", "Laba Bersih"],
        PROJECTION,
        widths=["21%", "7%", "12%", "12%", "11%", "12%", "12%", "13%"],
        total_row=[
            ("Total Proyeksi Tahun 1 (12 Bulan)", 5, "right-bold"),
            ("Rp31.665.000", 1, "num"),
            ("Rp11.400.000", 1, "num"),
            ("Rp20.265.000", 1, "num"),
        ],
        compact=True,
        align_right_cols={1, 2, 3, 4, 5, 6, 7},
    )
    t81 = render_table(
        ["No", "Nama & NIM", "Peran dalam Tim", "Tanggung Jawab Modul & Operasional"],
        [(no, f"{name}\nNIM {nim}", role, resp) for (no, name, nim, role, resp) in TEAM_MEMBERS],
        widths=["6%", "26%", "22%", "46%"],
    )

    cover_rows = "".join(
        f'<tr><td class="cov-no">{no}</td><td class="cov-name">{"<strong>" + esc(name) + "</strong>" if no == "1." else esc(name)}</td><td class="cov-nim">{nim}</td></tr>'
        for (no, name, nim, _, _) in TEAM_MEMBERS
    )

    sources_li = "".join(f"<li>{esc(s)}</li>" for s in SOURCES)

    return f"""<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8"/>
<title>Proposal Business Plan — RuangRT (FTF Vol. 5)</title>
<style>
  @page {{
    size: A4 portrait;
    margin: 2.5cm 2.5cm 2.5cm 2.5cm;
    @bottom-center {{
      content: counter(page);
      font-family: "Times New Roman", "Liberation Serif", Times, serif;
      font-size: 11pt;
      color: #000000;
    }}
  }}
  @page cover {{
    margin: 2.5cm 2.5cm 2.5cm 2.5cm;
    @bottom-center {{ content: none; }}
  }}
  @page appendix {{
    margin: 2.2cm 2.2cm 2.2cm 2.2cm;
    @bottom-center {{
      content: "Lampiran";
      font-family: "Times New Roman", "Liberation Serif", Times, serif;
      font-size: 11pt;
      color: #000000;
    }}
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    padding: 0;
    font-family: "Times New Roman", "Liberation Serif", Times, serif;
    font-size: 12pt;
    line-height: 1.5;
    color: #000000;
  }}

  /* Cover */
  .cover-page {{
    page: cover;
    page-break-after: always;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    min-height: 24.4cm;
    text-align: center;
  }}
  .cover-page p {{
    text-align: center;
    text-indent: 0;
  }}
  .cover-title {{
    font-size: 13.5pt;
    font-weight: 700;
    line-height: 1.45;
    text-transform: uppercase;
    margin: 0 0 8pt 0;
  }}
  .cover-sub {{
    font-size: 12pt;
    font-style: italic;
    line-height: 1.5;
    margin: 8pt 0 0 0;
  }}
  .cover-logo {{
    margin: 22pt auto;
    height: 148px;
    width: auto;
    display: block;
  }}
  .cover-author-head {{
    font-size: 12pt;
    font-weight: 700;
    margin: 0 0 4pt 0;
  }}
  .cover-team-table {{
    margin: 10pt auto 0 auto;
    width: 78%;
    border-collapse: collapse;
    text-align: left;
    font-size: 12pt;
    line-height: 1.55;
  }}
  .cover-team-table td {{
    padding: 2pt 4pt;
    vertical-align: top;
  }}
  .cov-no {{ width: 9%; }}
  .cov-name {{ width: 67%; }}
  .cov-nim {{ width: 24%; text-align: right; }}
  .cover-footer {{
    font-size: 12pt;
    font-weight: 700;
    line-height: 1.45;
    text-transform: uppercase;
    margin-top: 24pt;
  }}

  /* Chapters */
  .chapter {{
    page-break-before: always;
  }}
  .chapter-first {{
    page-break-before: auto;
  }}
  h1.bab-title {{
    font-size: 12.5pt;
    font-weight: 700;
    text-align: center;
    text-transform: uppercase;
    line-height: 1.4;
    margin: 0 0 12pt 0;
  }}
  h2.sub-title {{
    font-size: 12pt;
    font-weight: 700;
    margin: 11pt 0 5pt 0;
    line-height: 1.4;
    page-break-after: avoid;
  }}
  p {{
    margin: 0 0 8pt 0;
    text-align: justify;
    text-indent: 1.1cm;
  }}
  p.no-indent {{
    text-indent: 0;
  }}
  p.caption {{
    text-indent: 0;
    font-size: 11pt;
    font-weight: 700;
    margin: 8pt 0 4pt 0;
    text-align: left;
    page-break-after: avoid;
  }}
  p.note {{
    text-indent: 0;
    font-size: 10.5pt;
    font-style: italic;
    margin: 6pt 0 8pt 0;
  }}
  ol, ul {{
    margin: 4pt 0 8pt 0;
    padding-left: 0.75cm;
  }}
  li {{
    margin-bottom: 5pt;
    text-align: justify;
  }}

  /* Tables */
  table.tbl {{
    width: 100%;
    border-collapse: collapse;
    margin: 4pt 0 8pt 0;
    font-size: 10.2pt;
    line-height: 1.32;
  }}
  table.tbl.tbl-compact {{
    font-size: 9.2pt;
    line-height: 1.28;
  }}
  table.tbl th, table.tbl td {{
    border: 0.8pt solid #000000;
    padding: 3.8pt 5pt;
    vertical-align: top;
    text-align: left;
  }}
  table.tbl thead th {{
    background-color: #EFEFEF;
    font-weight: 700;
    text-align: left;
  }}
  table.tbl td.num {{
    text-align: right;
    white-space: nowrap;
  }}
  table.tbl td.right-bold {{
    text-align: right;
  }}
  table.tbl tr.total-row td {{
    background-color: #F7F7F7;
  }}
  table.tbl tr {{
    break-inside: avoid;
    page-break-inside: avoid;
  }}

  /* Sources */
  .ref-list {{
    font-size: 10.5pt;
    line-height: 1.38;
    padding-left: 0.65cm;
  }}
  .ref-list li {{
    margin-bottom: 4pt;
  }}

  /* Appendices */
  .appendix-page {{
    page: appendix;
    page-break-before: always;
  }}
  .hero-shot-wrap {{
    text-align: center;
    margin: 8pt 0 10pt 0;
  }}
  .hero-shot {{
    width: 90%;
    max-height: 7.4cm;
    object-fit: cover;
    border: 0.8pt solid #999999;
    display: block;
    margin: 0 auto 4pt auto;
  }}
  .img-cap {{
    font-size: 9.5pt;
    text-align: center;
    text-indent: 0;
    margin: 0;
    line-height: 1.3;
  }}
  .phone-grid {{
    display: table;
    width: 100%;
    table-layout: fixed;
    margin-top: 6pt;
  }}
  .phone-cell {{
    display: table-cell;
    vertical-align: top;
    text-align: center;
    padding: 0 5pt;
  }}
  .phone-shot {{
    width: 100%;
    max-height: 9.0cm;
    object-fit: contain;
    border: 0.8pt solid #999999;
    display: block;
    margin: 0 auto 4pt auto;
  }}

  /* BMC Table */
  table.bmc {{
    width: 100%;
    border-collapse: collapse;
    margin-top: 6pt;
    font-size: 9.2pt;
    line-height: 1.3;
  }}
  table.bmc th, table.bmc td {{
    border: 0.8pt solid #000000;
    padding: 5pt 5.5pt;
    vertical-align: top;
    text-align: left;
  }}
  table.bmc th {{
    background-color: #EFEFEF;
    font-weight: 700;
  }}
  table.bmc ul {{
    margin: 0;
    padding-left: 11pt;
  }}
  table.bmc li {{
    margin-bottom: 2.5pt;
    text-align: left;
  }}
</style>
</head>
<body>

<!-- COVER PAGE -->
<section class="cover-page">
  <div>
    <p class="cover-title" style="margin-bottom: 10pt;">PROPOSAL BUSINESS PLAN</p>
    <p class="cover-title">RUANGRT: PLATFORM DIGITAL ADMINISTRASI, TRANSPARANSI KAS, DAN KEAMANAN SIAGA RT/RW TERINTEGRASI BERBASIS WEB &amp; ANDROID UNTUK LINGKUNGAN RIAU</p>
    <p class="cover-sub">Lomba Business Plan Mahasiswa<br/>Fasilkom Technopreneur Fest (FTF) Vol. 5 — Tech for Riau</p>
  </div>

  <div>
    <img class="cover-logo" src="file://{LP3I_LOGO}" alt="Logo Politeknik LP3I Pekanbaru"/>
  </div>

  <div>
    <p class="cover-author-head">Disusun Oleh:</p>
    <p class="cover-author-head">Tim RuangRT</p>
    <table class="cover-team-table">
      {cover_rows}
    </table>
  </div>

  <div class="cover-footer">
    PROGRAM STUDI MANAJEMEN INFORMATIKA<br/>
    POLITEKNIK LP3I KAMPUS PEKANBARU<br/>
    2026
  </div>
</section>

<!-- BAB 1 -->
<section class="chapter-first">
  <h1 class="bab-title">BAB 1<br/>RINGKASAN EKSEKUTIF</h1>
  <p><strong>RuangRT</strong> adalah platform perangkat lunak layanan komunitas (<em>Civic &amp; Community SaaS</em>) berbasis Website (<strong>ruangrt.walworks.my.id</strong>) dan Aplikasi Android yang dirancang khusus untuk memodernisasi tata kelola administrasi, transparansi kas iuran, pemetaan rumah warga, serta koordinasi keamanan lingkungan tingkat Rukun Tetangga (RT) dan Rukun Warga (RW) di Kota Pekanbaru dan Provinsi Riau. Sebagai ibu kota provinsi dengan pertumbuhan perumahan yang pesat, Kota Pekanbaru tercatat memiliki <strong>3.081 RT</strong> dan <strong>763 RW</strong> yang tersebar pada <strong>83 kelurahan</strong> dan <strong>15 kecamatan</strong> dengan populasi sekitar <strong>1.192.990 jiwa</strong> (BPS Kota Pekanbaru &amp; Pemerintah Kota Pekanbaru). Di tingkat provinsi, terdapat <strong>1.870 desa/kelurahan</strong> (termasuk <strong>271 kelurahan</strong>) yang menjadi fondasi kehidupan bertetangga di Riau (BPS Provinsi Riau).</p>

  <p>Meskipun peran RT/RW sangat vital bagi kerukunan dan keamanan warga sehari-hari, mayoritas pengelolaan lingkungan di Pekanbaru masih dilakukan secara manual lewat buku tulis, potongan kertas kwitansi, dan grup WhatsApp yang rentan tenggelam, tidak teraudit, dan menyulitkan serah terima antar periode pengurus. Berbeda dari sekadar konsep di atas kertas, <strong>RuangRT telah dibangun dan beroperasi aktif secara daring</strong> pada infrastruktur server mandiri (React + TypeScript, Express.js, PostgreSQL, WebSocket Real-Time) lengkap dengan aplikasi mobile Android siap pasang.</p>

  <p>Ekosistem RuangRT menyatukan tujuh modul terpadu yang terisolasi ketat per lingkungan RT (<em>multi-tenant</em>), yaitu: <strong>Buku Kas Transparan, Iuran QRIS &amp; Audit Reversal</strong>; <strong>RuangRT Siaga</strong> (Walkie-Talkie <em>Push-to-Talk</em>, tombol SOS darurat, dan radar lokasi); <strong>Peta Rumah Warga per RT</strong> berbasis OpenStreetMap; <strong>Jadwal Piket Ronda &amp; Check-In Petugas</strong>; <strong>Surat Pengantar RT Digital</strong> (privat pemohon &amp; Ketua RT, PDF A4, TTD digital, dan kode QR verifikasi); <strong>Lapor Warga, Buku Tamu 1×24 Jam &amp; Inventaris Aset RT</strong>; serta <strong>Musyawarah Voting 1-Rumah-1-Suara &amp; Arsip Backup RT</strong>.</p>

  <p>Dari sisi model bisnis berbasis asumsi konservatif Tahun 1, RuangRT menerapkan skema <em>freemium</em> ramah lingkungan: <strong>paket RT Dasar gratis</strong> (hingga 30 KK) untuk mempercepat adopsi, diikuti <strong>Langganan RT Pro Rp49.000/bulan</strong> (setara ±Rp500–Rp1.000 per rumah dari kas RT), <strong>Paket Onboarding Digitalisasi Awal Rp150.000/RT</strong>, serta <strong>Mitra Banner UMKM Sekitar Lingkungan Rp150.000/bulan</strong>. Dengan modal awal ramping <strong>Rp4.500.000</strong> dan biaya operasional <strong>Rp950.000/bulan</strong>, titik impas operasional (BEP) tercapai pada <strong>20 RT Pro aktif</strong> (Triwulan 2), dengan proyeksi pendapatan Tahun 1 sebesar <strong>Rp31.665.000</strong> dan laba bersih operasional <strong>Rp20.265.000</strong> (margin 64,0%).</p>
</section>

<!-- BAB 2 -->
<section class="chapter">
  <h1 class="bab-title">BAB 2<br/>LATAR BELAKANG DAN MASALAH</h1>

  <h2 class="sub-title">2.1 Konteks Pertumbuhan Permukiman &amp; Digitalisasi Warga di Riau</h2>
  <p>Kota Pekanbaru merupakan pusat pertumbuhan ekonomi dan permukiman utama di Provinsi Riau. Berdasarkan data resmi Badan Pusat Statistik (BPS) Kota Pekanbaru dan Pemerintah Kota Pekanbaru, wilayah administrasi Kota Pekanbaru mencakup <strong>15 kecamatan</strong>, <strong>83 kelurahan</strong>, <strong>763 Rukun Warga (RW)</strong>, dan <strong>3.081 Rukun Tetangga (RT)</strong> dengan jumlah penduduk mencapai sekitar <strong>1.192.990 jiwa</strong>. Pada skala Provinsi Riau, BPS mencatat sebanyak <strong>1.870 wilayah setingkat desa/kelurahan</strong> (termasuk <strong>271 kelurahan</strong>) yang tersebar di 12 kabupaten/kota, dengan kawasan perumahan berkembang pesat di koridor Tuah Madani (Panam), Marpoyan Damai, Bukit Raya, Tenayan Raya, Rumbai, hingga wilayah penyangga Kampar dan Siak.</p>

  <p>Di sisi lain, Survei Penetrasi Internet Indonesia APJII Tahun 2025 menunjukkan bahwa penetrasi internet nasional telah mencapai <strong>80,66%</strong> atau <strong>229,42 juta pengguna</strong>, dengan kepemilikan ponsel pintar yang sangat merata pada kepala keluarga usia produktif di kawasan perkotaan Riau. Namun, tingginya konektivitas digital warga tersebut belum diimbangi oleh perangkat tata kelola lingkungan RT/RW yang tertib, transparan, dan terintegrasi.</p>

  <h2 class="sub-title">2.2 Permasalahan Nyata di Lingkungan RT/RW Pekanbaru &amp; Riau</h2>
  <p>Berdasarkan observasi langsung tim terhadap praktik administrasi dan keamanan di sejumlah lingkungan RT/RW serta kawasan perumahan di Kota Pekanbaru, teridentifikasi lima persoalan mendasar yang terus berulang:</p>
  <ol>
    <li><strong>Minimnya Transparansi Kas &amp; Pembukuan Iuran yang Rentan Selisih:</strong> Bendahara RT umumnya masih menagih iuran kebersihan/keamanan secara manual atau lewat transfer tanpa pencatatan terpadu. Rekap kas bulanan sering berupa foto buku tulis atau pesan teks di grup WhatsApp sehingga warga sulit memantau saldo kas secara terbuka dan berisiko menimbulkan kecurigaan.</li>
    <li><strong>Pengurusan Surat Pengantar Lambat &amp; Rawan Kebocoran Privasi:</strong> Warga pekerja sering kesulitan menemui Ketua RT di jam kerja untuk meminta surat pengantar domisili, KTP/KK, atau SKTM. Di sisi lain, pengiriman data KTP/KK melalui grup chat berisiko membuka data pribadi warga kepada pihak yang tidak berkepentingan.</li>
    <li><strong>Koordinasi Keamanan, Ronda &amp; Keadaan Darurat Tidak Terstruktur:</strong> Saat terjadi situasi mendesak (pencurian, kebakaran, banjir lokal, atau warga butuh bantuan medis), pesan darurat di grup WhatsApp sering tenggelam oleh obrolan harian. Selain itu, jadwal piket ronda kerap tidak tersosialisasi dengan rapi dan belum memiliki catatan kehadiran petugas.</li>
    <li><strong>Belum Adanya Peta Rumah Warga &amp; Pencatatan Tamu 1×24 Jam:</strong> Pengurus RT baru, petugas ronda, maupun kurir layanan darurat sering tidak mengetahui lokasi pasti rumah warga tertentu—terutama di perumahan baru dengan banyak penyewa/kontrakan—sementara pelaporan tamu menginap 1×24 jam jarang tercatat secara tertib.</li>
    <li><strong>Hilangnya Arsip Saat Pergantian Periode Pengurus RT:</strong> Karena data warga, inventaris aset RT (tenda, kursi, sound system), dan riwayat keuangan tersebar di ponsel pribadi pengurus lama, setiap pergantian Ketua RT/Bendahara hampir selalu memaksa pengurus baru mendata ulang dari nol.</li>
  </ol>
</section>

<!-- BAB 3 -->
<section class="chapter">
  <h1 class="bab-title">BAB 3<br/>SOLUSI ATAU PRODUK</h1>

  <h2 class="sub-title">3.1 Ekosistem Produk RuangRT (Live, Multi-Tenant &amp; Siap Pakai)</h2>
  <p><strong>RuangRT</strong> menghadirkan solusi digital <em>all-in-one</em> yang menyatukan kebutuhan pengurus RT (Ketua RT, Bendahara, Staf/Keamanan) dan seluruh warga dalam satu platform terisolasi ketat per lingkungan RT (<em>strict multi-tenant isolation</em>) sehingga data RT A tidak pernah bercampur dengan RT B. Seluruh komponen sistem telah dibangun dan berjalan aktif di server produksi:</p>
  <ul>
    <li><strong>Portal Web &amp; Dashboard RuangRT (https://ruangrt.walworks.my.id):</strong> Dibangun dengan React 19, TypeScript, Vite, dan Tailwind CSS dengan pemisahan antarmuka sesuai peran (Ketua RT, Bendahara, Staf, Portal Warga, serta Super Admin pengelola platform), dilengkapi mode terang/gelap dan cetak PDF formal.</li>
    <li><strong>Aplikasi Mobile Android RuangRT:</strong> Tersedia sebagai paket instalasi Android resmi yang langsung dapat diunduh dari halaman depan website dan diperbarui terpusat oleh Super Admin, memudahkan warga menerima pengumuman, memantau peta rumah, check-in ronda, serta menggunakan Walkie-Talkie &amp; SOS Siaga dari genggaman.</li>
    <li><strong>Backend API, Basis Data &amp; Real-Time Server Mandiri:</strong> Ditenagai Express.js, PostgreSQL dengan Drizzle ORM, autentikasi berbasis peran (RBAC), penyimpanan media terverifikasi berupa tautan ringan (<em>server-side uploads</em>), serta WebSocket <em>real-time</em> untuk siaran suara Walkie-Talkie PTT dan peringatan darurat SOS.</li>
  </ul>

  <h2 class="sub-title">3.2 Inovasi dan Keunggulan Fitur Utama</h2>
  <p class="caption">Tabel 3.1. Inovasi dan Keunggulan Fitur Utama Ekosistem RuangRT</p>
  {t31}
</section>

<!-- BAB 4 -->
<section class="chapter">
  <h1 class="bab-title">BAB 4<br/>ANALISIS PASAR DAN PESAING</h1>

  <h2 class="sub-title">4.1 Estimasi Ukuran Pasar (TAM – SAM – SOM) di Riau</h2>
  <p>Perhitungan peluang pasar disusun merujuk langsung pada statistik resmi BPS Provinsi Riau, BPS Kota Pekanbaru, dan APJII 2025 dengan penetapan target konservatif Tahun 1 agar terukur bagi tim mahasiswa:</p>
  <p class="caption">Tabel 4.1. Estimasi Ukuran Pasar (TAM – SAM – SOM) RuangRT di Riau</p>
  {t41}

  <h2 class="sub-title">4.2 Analisis Pesaing dan Posisi Kompetitif</h2>
  <p>Pengelolaan lingkungan RT/RW di Pekanbaru saat ini umumnya mengandalkan kombinasi grup WhatsApp, spreadsheet manual, buku tulis, atau aplikasi pengelolaan perumahan elit (IPL) yang berbiaya tinggi. Tabel berikut membandingkan posisi kompetitif RuangRT secara objektif:</p>
  <p class="caption">Tabel 4.2. Perbandingan Posisi Kompetitif RuangRT dengan Alternatif yang Ada</p>
  {t42}

  <h2 class="sub-title">4.3 Analisis SWOT Strategis</h2>
  <ul>
    <li><strong>Strengths (Kekuatan):</strong> Produk Web dan Android sudah beroperasi nyata secara <em>live</em> di domain mandiri; fitur dirancang utuh mengikuti alur nyata RT/RW Indonesia (dari kas QRIS, surat pengantar PDF+QR+TTD, jadwal ronda, peta rumah per RT, hingga Walkie-Talkie/SOS Siaga); struktur biaya rendah karena dikembangkan penuh oleh tim internal.</li>
    <li><strong>Weaknesses (Kelemahan):</strong> Merek RuangRT masih berada pada tahap pengenalan awal di kalangan pengurus RT/RW Pekanbaru, serta sebagian pengurus RT berusia senior membutuhkan pendampingan singkat saat migrasi data warga awal.</li>
    <li><strong>Opportunities (Peluang):</strong> Pertumbuhan kawasan perumahan baru di Pekanbaru (Panam, Marpoyan, Tenayan, Rumbai) dihuni keluarga muda yang menuntut transparansi kas digital dan keamanan terpadu; dukungan program digitalisasi kelurahan/RT di Riau membuka ruang kolaborasi luas.</li>
    <li><strong>Threats (Ancaman):</strong> Kebiasaan lama menggunakan grup WhatsApp dan pencatatan kertas yang dianggap sudah cukup. <em>Mitigasi:</em> menyediakan paket <strong>RT Dasar Gratis</strong> (hingga 30 KK), layanan pendampingan input data awal di lokasi, serta tampilan antarmuka sederhana khusus warga non-teknis.</li>
  </ul>
</section>

<!-- BAB 5 -->
<section class="chapter">
  <h1 class="bab-title">BAB 5<br/>STRATEGI PEMASARAN</h1>

  <h2 class="sub-title">5.1 Segmentasi, Targeting, dan Positioning (STP)</h2>
  <p>Segmen pelanggan RuangRT terbagi atas dua kelompok utama yang saling menguatkan: (1) <strong>Pengurus RT/RW &amp; Pengelola Perumahan Urban di Riau</strong> (Ketua RT, Bendahara, Sekretaris, dan Seksi Keamanan pada lingkungan berkapasitas 30–250 kepala keluarga) yang membutuhkan efisiensi pembukuan, kemudahan cetak surat, serta keamanan lingkungan; dan (2) <strong>UMKM Lokal Sekitar Perumahan</strong> (air galon, gas, servis AC, laundry, katering, bengkel, Wi-Fi lokal) yang membutuhkan kanal promosi langsung dan terpercaya ke warga sekitar. Positioning RuangRT adalah: <em>"Satu Aplikasi Lengkap untuk RT yang Transparan, Tertib Administrasi, dan Warga yang Selalu Siaga."</em></p>

  <h2 class="sub-title">5.2 Strategi Akuisisi RT &amp; Pertumbuhan Organik</h2>
  <ol>
    <li><strong>Strategi "RT Percontohan" per Kelurahan (Land &amp; Expand):</strong> Menggandeng 1–2 Ketua RT progresif di tiap klaster perumahan padat Pekanbaru (Tuah Madani/Panam, Marpoyan Damai, Bukit Raya, Rumbai, Tenayan Raya) dengan uji coba gratis dan pendampingan input data awal. Saat satu RT berhasil mempublikasikan laporan kas transparan dan surat ber-QR, RT tetangga dalam RW yang sama terdorong ikut bergabung melalui forum rapat RW.</li>
    <li><strong>Viralitas Produk (Product-Led Growth):</strong> Setiap surat pengantar yang diterbitkan RuangRT memuat tautan verifikasi QR publik dan nama platform, sementara kode undangan bergabung warga otomatis memperkenalkan RuangRT ke 50–150 kepala keluarga sekaligus dari satu pengurus RT yang mendaftar.</li>
    <li><strong>Konten Edukasi Lokal &amp; Demo Langsung:</strong> Produksi video pendek (Instagram Reels, TikTok, WhatsApp Status) yang menampilkan simulasi nyata fitur Walkie-Talkie Siaga, cetak surat pengantar RT dalam 1 menit, dan laporan kas transparan anti-curiga yang ditargetkan khusus wilayah Pekanbaru dan Riau.</li>
    <li><strong>Kemitraan Pengembang Perumahan &amp; Forum RW:</strong> Menawarkan RuangRT sebagai nilai tambah fasilitas digital gratis 3 bulan pertama bagi pengembang perumahan baru maupun paguyuban warga di Pekanbaru dan kabupaten penyangga Riau.</li>
  </ol>

  <h2 class="sub-title">5.3 Model Bisnis dan Aliran Pendapatan (Revenue Model)</h2>
  <p class="caption">Tabel 5.1. Skema Aliran Pendapatan (Revenue Model) RuangRT</p>
  {t51}
  <p class="note">Catatan: Paket RT Dasar (hingga 30 rumah tangga) dan seluruh akses portal warga (cek kas, pengumuman, jadwal ronda, pengajuan surat, lapor warga, voting) tetap 100% gratis bagi warga agar adopsi komunitas berlangsung cepat.</p>
</section>

<!-- BAB 6 -->
<section class="chapter">
  <h1 class="bab-title">BAB 6<br/>RENCANA OPERASIONAL</h1>

  <h2 class="sub-title">6.1 Alur Operasional Layanan End-to-End</h2>
  <p>Operasional RuangRT dirancang terotomatisasi pada sistem sehingga dapat dikelola secara efektif oleh tim inti 4 mahasiswa secara paralel dengan kegiatan akademik:</p>
  <ol>
    <li><strong>Pendaftaran Lingkungan RT &amp; Isolasi Tenant (&lt;10 Menit):</strong> Ketua RT mendaftar melalui Web/Android, melengkapi profil RT/RW, kota, dan rekening/QRIS kas resmi. Sistem otomatis membuat ruang kerja terisolasi khusus RT tersebut beserta kode/QR undangan warga.</li>
    <li><strong>Onboarding Warga &amp; Pemetaan Rumah:</strong> Warga bergabung lewat tautan/QR undangan, melengkapi data rumah, dan menandai titik koordinat GPS rumah pada peta per RT. Pengurus memverifikasi keanggotaan serta menetapkan peran (Bendahara, Staf Keamanan, Warga).</li>
    <li><strong>Operasional Harian Terpadu:</strong> Bendahara menerbitkan tagihan &amp; memverifikasi pembayaran QRIS; Ketua RT menyetujui surat pengantar PDF+QR bertanda tangan digital; seksi keamanan mengatur jadwal ronda &amp; memantau kanal RuangRT Siaga (Walkie-Talkie/SOS); warga aktif menggunakan Lapor Warga, Buku Tamu, Inventaris, dan Voting.</li>
    <li><strong>Dukungan Berkelanjutan &amp; Arsip Periode:</strong> Tim menyediakan bantuan cepat via WhatsApp bagi pengurus RT serta fitur ekspor backup lengkap JSON/CSV sehingga seluruh riwayat lingkungan aman saat pergantian pengurus.</li>
  </ol>

  <h2 class="sub-title">6.2 Infrastruktur Teknologi, Keamanan &amp; Privasi Data</h2>
  <p>RuangRT beroperasi pada server produksi berprotokol HTTPS penuh dengan basis data PostgreSQL terstruktur. Arsitektur keamanan menerapkan isolasi <em>multi-tenant</em> berbasis <em>tenantId</em> di seluruh endpoint, otorisasi peran ketat (RBAC) sehingga isi Surat Pengantar hanya dapat diakses pemohon dan Ketua RT, verifikasi tanda tangan digital &amp; foto yang disimpan sebagai tautan file terproteksi (bukan raw base64 di database), pembatasan laju permintaan (<em>rate limiting</em>), serta pencatatan <em>audit log</em> tak dapat dihapus untuk setiap transaksi kas sensitif.</p>

  <h2 class="sub-title">6.3 Roadmap Operasional 12 Bulan (Tahun 1)</h2>
  <p class="caption">Tabel 6.1. Roadmap Operasional dan Target Capaian Tahun 1</p>
  {t61}

  <h2 class="sub-title">6.4 Dampak Sosial dan Ekonomi bagi Provinsi Riau</h2>
  <ul>
    <li><strong>Transparansi &amp; Kerukunan Sosial Warga Riau:</strong> Keterbukaan laporan kas iuran, mekanisme voting 1-rumah-1-suara, dan kejelasan tindak lanjut laporan warga meminimalkan konflik internal lingkungan serta memperkuat budaya gotong royong modern.</li>
    <li><strong>Peningkatan Keamanan Permukiman Berbasis Teknologi:</strong> Kombinasi Peta Rumah per RT, Buku Tamu 1×24 Jam, Jadwal Ronda, serta Walkie-Talkie PTT dan tombol SOS darurat membantu mempercepat respons warga dan petugas siskamling terhadap gangguan keamanan maupun bencana lokal.</li>
    <li><strong>Pemberdayaan Ekonomi UMKM Sekitar Perumahan:</strong> Kanal promosi terkurasi pada portal warga membuka pasar hiper-lokal berbiaya terjangkau bagi pelaku usaha kecil di sekitar perumahan Pekanbaru dan Riau sekaligus mendorong literasi pembayaran nontunai QRIS di tingkat rumah tangga.</li>
  </ul>
</section>

<!-- BAB 7 -->
<section class="chapter">
  <h1 class="bab-title">BAB 7<br/>RENCANA KEUANGAN</h1>
  <p>Seluruh proyeksi keuangan pada bab ini disusun menggunakan asumsi konservatif Tahun 1 untuk rintisan digital berskala tim mahasiswa. Karena ekosistem inti Web, Backend Multi-Tenant, RuangRT Siaga, dan Aplikasi Android telah selesai dikembangkan mandiri oleh tim (<em>sweat equity</em>), kebutuhan modal awal difokuskan sepenuhnya pada infrastruktur produksi, publikasi Google Play, serta sosialisasi dan onboarding pengurus RT di Kota Pekanbaru.</p>

  <h2 class="sub-title">7.1 Kebutuhan Investasi Awal (CAPEX) dan Biaya Operasional Rutin (OPEX)</h2>
  <p class="caption">Tabel 7.1. Rincian Kebutuhan Investasi Awal (CAPEX)</p>
  {t71}

  <p class="caption">Tabel 7.2. Rincian Biaya Operasional Rutin Bulanan dan Tahunan (OPEX)</p>
  {t72}

  <h2 class="sub-title">7.2 Proyeksi Pendapatan dan Arus Kas Tahun 1 (Triwulanan)</h2>
  <p>Proyeksi pendapatan dihitung secara konservatif dari tiga aliran pendapatan nyata: Langganan RT Pro (<strong>Rp49.000/RT/bulan</strong>), Paket Onboarding Digitalisasi RT (<strong>Rp150.000/RT</strong>), dan Mitra Banner UMKM Sekitar Lingkungan (<strong>Rp150.000/slot/bulan</strong>):</p>
  <p class="caption">Tabel 7.3. Proyeksi Pendapatan, OPEX, dan Laba Bersih Tahun 1 (Triwulanan)</p>
  {t73}

  <h2 class="sub-title">7.3 Analisis Kelayakan Finansial (BEP, Margin &amp; Payback Period)</h2>
  <ul>
    <li><strong>Titik Impas Operasional (Break-Even Point):</strong> Dengan OPEX rutin Rp950.000/bulan, bisnis mencapai impas operasional cukup dengan <strong>20 RT Pro aktif</strong> (atau kombinasi 14 RT Pro ditambah 2 mitra banner UMKM lokal). Target ini sangat terukur (kurang dari 0,7% dari 3.081 RT di Kota Pekanbaru) dan diproyeksikan tercapai pada <strong>Triwulan 2</strong>.</li>
    <li><strong>Profitabilitas Tahun 1:</strong> Total proyeksi omzet Tahun 1 sebesar <strong>Rp31.665.000</strong> dikurangi total OPEX tahunan <strong>Rp11.400.000</strong> menghasilkan laba bersih operasional sebesar <strong>Rp20.265.000</strong> (margin laba bersih operasional <strong>64,0%</strong>).</li>
    <li><strong>Pengembalian Modal Awal (Payback Period):</strong> Setelah memperhitungkan investasi modal awal sebesar Rp4.500.000, arus kas bersih kumulatif Tahun 1 mencatat surplus <strong>Rp15.765.000</strong>, dengan perkiraan balik modal penuh tercapai pada awal <strong>Triwulan 3 (bulan ke-7 hingga ke-8)</strong>.</li>
  </ul>
</section>

<!-- BAB 8 -->
<section class="chapter">
  <h1 class="bab-title">BAB 8<br/>PROFIL TIM</h1>
  <p>Tim <strong>RuangRT</strong> terdiri dari 4 mahasiswa aktif <strong>Program Studi Manajemen Informatika (Kelas MI 25), Politeknik LP3I Kampus Pekanbaru</strong> yang memiliki pembagian peran teknis, keamanan sistem, tata kelola keuangan, dan operasional lapangan secara terstruktur serta telah terbukti membangun ekosistem Web, Server Real-Time, dan Aplikasi Android RuangRT hingga berjalan aktif secara daring:</p>

  <p class="caption">Tabel 8.1. Susunan Anggota dan Pembagian Tugas Tim RuangRT</p>
  {t81}

  <h2 class="sub-title">Daftar Sumber Data dan Referensi</h2>
  <ol class="ref-list">
    {sources_li}
  </ol>
</section>

<!-- LAMPIRAN 1 -->
<section class="appendix-page">
  <h1 class="bab-title">LAMPIRAN 1<br/>BUKTI PRODUK LIVE (WEB &amp; ANDROID RUANGRT)</h1>
  <p class="no-indent" style="font-size:11pt;">Seluruh tampilan berikut merupakan tangkapan layar asli dari ekosistem <strong>RuangRT</strong> yang telah aktif beroperasi pada <em>https://ruangrt.walworks.my.id</em> dan aplikasi Android produksi (bukan sekadar desain konsep):</p>

  <div class="hero-shot-wrap">
    <img class="hero-shot" src="file://{WEB_HERO}" alt="Portal Web RuangRT"/>
    <p class="img-cap"><em>Gambar L.1 — Portal Web RuangRT (ruangrt.walworks.my.id): beranda publik, informasi transparansi kas, peta, &amp; distribusi APK Android.</em></p>
  </div>

  <div class="phone-grid">
    <div class="phone-cell">
      <img class="phone-shot" src="file://{SCREEN_BERANDA}" alt="Beranda & Kas RuangRT Android"/>
      <p class="img-cap"><em>Gambar L.2 — Beranda Android RuangRT, Ringkasan Kas Transparan &amp; Menu Cepat.</em></p>
    </div>
    <div class="phone-cell">
      <img class="phone-shot" src="file://{SCREEN_PETA}" alt="Peta Rumah Warga per RT Android"/>
      <p class="img-cap"><em>Gambar L.3 — Peta Interaktif Lokasi Rumah Warga Terisolasi per Lingkungan RT.</em></p>
    </div>
    <div class="phone-cell">
      <img class="phone-shot" src="file://{SCREEN_SIAGA}" alt="RuangRT Siaga Walkie-Talkie & SOS"/>
      <p class="img-cap"><em>Gambar L.4 — RuangRT Siaga: Walkie-Talkie Push-to-Talk &amp; Tombol SOS Darurat.</em></p>
    </div>
  </div>
</section>

<!-- LAMPIRAN 2 -->
<section class="appendix-page">
  <h1 class="bab-title">LAMPIRAN 2<br/>BUSINESS MODEL CANVAS (BMC) RUANGRT</h1>
  <table class="bmc">
    <colgroup>
      <col style="width:20%;"/>
      <col style="width:20%;"/>
      <col style="width:22%;"/>
      <col style="width:19%;"/>
      <col style="width:19%;"/>
    </colgroup>
    <thead>
      <tr>
        <th>Key Partners</th>
        <th>Key Activities</th>
        <th>Value Propositions</th>
        <th>Customer Relationships</th>
        <th>Customer Segments</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>
          <ul>
            <li>Pengurus RT/RW &amp; Forum Ketua RW di Kota Pekanbaru dan Riau.</li>
            <li>Pengelola/pengembang kawasan perumahan urban &amp; subsidi.</li>
            <li>UMKM sekitar perumahan (air galon, gas, servis AC, laundry, katering, Wi-Fi lokal).</li>
            <li>Penyedia infrastruktur cloud, domain, &amp; pembayaran QRIS.</li>
          </ul>
        </td>
        <td>
          <ul>
            <li>Pengembangan &amp; pemeliharaan Web, Backend PostgreSQL, WebSocket Siaga, &amp; Android.</li>
            <li>Sosialisasi &amp; pendampingan onboarding RT percontohan.</li>
            <li>Pemeliharaan keamanan privasi multi-tenant &amp; backup data.</li>
            <li>Kurasi mitra UMKM lokal sekitar lingkungan.</li>
          </ul>
        </td>
        <td>
          <strong>Untuk Pengurus RT/RW:</strong>
          <ul>
            <li>Pembukuan kas transparan, verifikasi QRIS, &amp; audit reversal.</li>
            <li>Penerbitan surat pengantar PDF A4 ber-QR &amp; TTD digital.</li>
            <li>Peta rumah per RT, jadwal ronda, inventaris, &amp; arsip backup lengkap.</li>
          </ul>
          <strong>Untuk Warga:</strong>
          <ul>
            <li>Gratis akses penuh, kas terbuka, ajukan surat dari rumah, voting adil, serta Walkie-Talkie &amp; SOS Siaga.</li>
          </ul>
        </td>
        <td>
          <ul>
            <li>Layanan mandiri melalui portal Web &amp; Aplikasi Android.</li>
            <li>Pendampingan onboarding pengurus RT via WhatsApp &amp; kunjungan awal.</li>
            <li>Notifikasi cepat tagihan, status surat, pengumuman, &amp; siaga darurat.</li>
            <li>Pembaruan aplikasi Android berkala &amp; dukungan teknis berkelanjutan.</li>
          </ul>
        </td>
        <td>
          <ul>
            <li>Pengurus RT/RW &amp; lingkungan perumahan urban di Kota Pekanbaru (3.081 RT / 763 RW) &amp; Provinsi Riau (1.870 desa/kelurahan).</li>
            <li>Warga &amp; kepala keluarga di kawasan permukiman Riau.</li>
            <li>UMKM lokal yang membidik pasar rumah tangga sekitar perumahan.</li>
          </ul>
        </td>
      </tr>
      <tr>
        <th>Key Resources</th>
        <th colspan="2">Channels</th>
        <th colspan="2">Cost Structure &amp; Revenue Streams</th>
      </tr>
      <tr>
        <td>
          <ul>
            <li>Platform live Web (<em>ruangrt.walworks.my.id</em>), Backend Multi-Tenant, &amp; Aplikasi Android RuangRT.</li>
            <li>Modul RuangRT Siaga (PTT, SOS, Radar) &amp; generator PDF+QR surat resmi.</li>
            <li>Tim inti 4 pengembang Manajemen Informatika.</li>
          </ul>
        </td>
        <td colspan="2">
          <ul>
            <li>Portal Web <em>ruangrt.walworks.my.id</em> &amp; tautan verifikasi QR surat pengantar.</li>
            <li>Aplikasi Android RuangRT (distribusi APK resmi &amp; Google Play Store).</li>
            <li>Sosialisasi langsung ke forum RT/RW &amp; pengelola perumahan Pekanbaru.</li>
            <li>Konten edukasi pendek di Instagram Reels, TikTok, dan grup WhatsApp warga.</li>
          </ul>
        </td>
        <td colspan="2">
          <strong>Cost Structure:</strong> Modal awal Rp4.500.000 (server produksi, domain, Play Console, materi sosialisasi &amp; onboarding awal) + OPEX Rp950.000/bulan.<br/><br/>
          <strong>Revenue Streams:</strong> Langganan RT Pro (Rp49.000/RT/bulan atau Rp490.000/tahun), Paket Onboarding Digitalisasi Awal RT (Rp150.000/RT), dan Mitra Banner UMKM Sekitar Lingkungan (Rp150.000/bulan).
        </td>
      </tr>
    </tbody>
  </table>
</section>

</body>
</html>
"""


def set_cell_shading(cell, fill_hex: str):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def set_table_borders(table):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        '<w:top w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:left w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:bottom w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:right w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:insideH w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '<w:insideV w:val="single" w:sz="6" w:space="0" w:color="000000"/>'
        '</w:tblBorders>'
    )
    tblPr.append(borders)


def add_page_number_field(run):
    fldChar1 = OxmlElement("w:fldChar")
    fldChar1.set(qn("w:fldCharType"), "begin")
    instrText = OxmlElement("w:instrText")
    instrText.set(qn("xml:space"), "preserve")
    instrText.text = "PAGE"
    fldChar2 = OxmlElement("w:fldChar")
    fldChar2.set(qn("w:fldCharType"), "separate")
    fldChar3 = OxmlElement("w:fldChar")
    fldChar3.set(qn("w:fldCharType"), "end")
    run._r.append(fldChar1)
    run._r.append(instrText)
    run._r.append(fldChar2)
    run._r.append(fldChar3)


def build_docx():
    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(2.5)
    section.bottom_margin = Cm(2.5)
    section.left_margin = Cm(2.5)
    section.right_margin = Cm(2.5)
    section.different_first_page_header_footer = True

    footer_p = section.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fr = footer_p.add_run()
    fr.font.name = "Times New Roman"
    fr.font.size = Pt(11)
    add_page_number_field(fr)

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    normal.font.color.rgb = RGBColor(0, 0, 0)
    normal.paragraph_format.line_spacing = 1.5
    normal.paragraph_format.space_after = Pt(6)

    def add_centered(text: str, size=12, bold=False, italic=False, space_after=6):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(space_after)
        r = p.add_run(text)
        r.font.name = "Times New Roman"
        r.font.size = Pt(size)
        r.bold = bold
        r.italic = italic
        return p

    def add_bab(num: str, title: str, break_before=True):
        if break_before:
            doc.add_page_break()
        add_centered(f"{num}\n{title}", size=12.5, bold=True, space_after=10)

    def add_sub(title: str):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.keep_with_next = True
        r = p.add_run(title)
        r.font.name = "Times New Roman"
        r.font.size = Pt(12)
        r.bold = True

    def add_body(text: str, indent=True):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.line_spacing = 1.5
        p.paragraph_format.space_after = Pt(6)
        if indent:
            p.paragraph_format.first_line_indent = Cm(1.0)
        r = p.add_run(text)
        r.font.name = "Times New Roman"
        r.font.size = Pt(12)

    def add_bullet(lead: str, text: str, numbered: str | None = None):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.left_indent = Cm(0.75)
        p.paragraph_format.first_line_indent = Cm(-0.4)
        p.paragraph_format.line_spacing = 1.5
        p.paragraph_format.space_after = Pt(4)
        prefix = f"{numbered} " if numbered else "• "
        r0 = p.add_run(prefix)
        r0.font.name = "Times New Roman"
        r0.font.size = Pt(12)
        r0.bold = bool(numbered)
        r1 = p.add_run(lead)
        r1.font.name = "Times New Roman"
        r1.font.size = Pt(12)
        r1.bold = True
        r2 = p.add_run(text)
        r2.font.name = "Times New Roman"
        r2.font.size = Pt(12)

    def add_caption(text: str):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.keep_with_next = True
        r = p.add_run(text)
        r.font.name = "Times New Roman"
        r.font.size = Pt(11)
        r.bold = True

    def add_data_table(headers: list[str], rows: list[tuple], total_row=None, font_pt=10, right_cols=None):
        right_cols = right_cols or set()
        t = doc.add_table(rows=1, cols=len(headers))
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        set_table_borders(t)
        hdr_cells = t.rows[0].cells
        for i, h in enumerate(headers):
            set_cell_shading(hdr_cells[i], "EFEFEF")
            hdr_cells[i].vertical_alignment = WD_ALIGN_VERTICAL.TOP
            p = hdr_cells[i].paragraphs[0]
            p.paragraph_format.line_spacing = 1.25
            p.paragraph_format.space_after = Pt(2)
            r = p.add_run(h)
            r.font.name = "Times New Roman"
            r.font.size = Pt(font_pt)
            r.bold = True
        for row in rows:
            cells = t.add_row().cells
            for i, val in enumerate(row):
                cells[i].vertical_alignment = WD_ALIGN_VERTICAL.TOP
                p = cells[i].paragraphs[0]
                p.paragraph_format.line_spacing = 1.25
                p.paragraph_format.space_after = Pt(2)
                if i in right_cols:
                    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
                r = p.add_run(str(val))
                r.font.name = "Times New Roman"
                r.font.size = Pt(font_pt)
        if total_row:
            cells = t.add_row().cells
            for cell in cells:
                set_cell_shading(cell, "F7F7F7")
            col_cursor = 0
            for text, span, align_right in total_row:
                target = cells[col_cursor]
                if span > 1:
                    target = target.merge(cells[col_cursor + span - 1])
                p = target.paragraphs[0]
                p.paragraph_format.line_spacing = 1.25
                p.paragraph_format.space_after = Pt(2)
                if align_right:
                    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
                r = p.add_run(text)
                r.font.name = "Times New Roman"
                r.font.size = Pt(font_pt)
                r.bold = True
                col_cursor += span

    # Cover
    add_centered("PROPOSAL BUSINESS PLAN", size=14, bold=True, space_after=8)
    add_centered(
        "RUANGRT: PLATFORM DIGITAL ADMINISTRASI, TRANSPARANSI KAS, DAN KEAMANAN SIAGA RT/RW TERINTEGRASI BERBASIS WEB & ANDROID UNTUK LINGKUNGAN RIAU",
        size=13.5, bold=True, space_after=10,
    )
    add_centered("Lomba Business Plan Mahasiswa\nFasilkom Technopreneur Fest (FTF) Vol. 5 — Tech for Riau", size=12, italic=True, space_after=24)

    p_logo = doc.add_paragraph()
    p_logo.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_logo.paragraph_format.space_after = Pt(24)
    p_logo.add_run().add_picture(str(LP3I_LOGO), height=Cm(4.2))

    add_centered("Disusun Oleh:\nTim RuangRT", size=12, bold=True, space_after=10)
    cov_tbl = doc.add_table(rows=len(TEAM_MEMBERS), cols=3)
    cov_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    for idx, (no, name, nim, _, _) in enumerate(TEAM_MEMBERS):
        c = cov_tbl.rows[idx].cells
        for ci, txt in enumerate([no, name, nim]):
            p = c[ci].paragraphs[0]
            p.paragraph_format.line_spacing = 1.4
            p.paragraph_format.space_after = Pt(2)
            if ci == 2:
                p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
            r = p.add_run(txt)
            r.font.name = "Times New Roman"
            r.font.size = Pt(12)
            if idx == 0 and ci == 1:
                r.bold = True

    p_sp = doc.add_paragraph()
    p_sp.paragraph_format.space_before = Pt(36)
    add_centered("PROGRAM STUDI MANAJEMEN INFORMATIKA\nPOLITEKNIK LP3I KAMPUS PEKANBARU\n2026", size=12, bold=True, space_after=0)

    # BAB 1
    add_bab("BAB 1", "RINGKASAN EKSEKUTIF")
    add_body("RuangRT adalah platform perangkat lunak layanan komunitas (Civic & Community SaaS) berbasis Website (ruangrt.walworks.my.id) dan Aplikasi Android yang dirancang khusus untuk memodernisasi tata kelola administrasi, transparansi kas iuran, pemetaan rumah warga, serta koordinasi keamanan lingkungan tingkat Rukun Tetangga (RT) dan Rukun Warga (RW) di Kota Pekanbaru dan Provinsi Riau. Sebagai ibu kota provinsi dengan pertumbuhan perumahan yang pesat, Kota Pekanbaru tercatat memiliki 3.081 RT dan 763 RW yang tersebar pada 83 kelurahan dan 15 kecamatan dengan populasi sekitar 1.192.990 jiwa (BPS Kota Pekanbaru & Pemerintah Kota Pekanbaru). Di tingkat provinsi, terdapat 1.870 desa/kelurahan (termasuk 271 kelurahan) yang menjadi fondasi kehidupan bertetangga di Riau (BPS Provinsi Riau).")
    add_body("Meskipun peran RT/RW sangat vital bagi kerukunan dan keamanan warga sehari-hari, mayoritas pengelolaan lingkungan di Pekanbaru masih dilakukan secara manual lewat buku tulis, potongan kertas kwitansi, dan grup WhatsApp yang rentan tenggelam, tidak teraudit, dan menyulitkan serah terima antar periode pengurus. Berbeda dari sekadar konsep di atas kertas, RuangRT telah dibangun dan beroperasi aktif secara daring pada infrastruktur server mandiri (React + TypeScript, Express.js, PostgreSQL, WebSocket Real-Time) lengkap dengan aplikasi mobile Android siap pasang.")
    add_body("Ekosistem RuangRT menyatukan tujuh modul terpadu yang terisolasi ketat per lingkungan RT (multi-tenant), yaitu: Buku Kas Transparan, Iuran QRIS & Audit Reversal; RuangRT Siaga (Walkie-Talkie Push-to-Talk, tombol SOS darurat, dan radar lokasi); Peta Rumah Warga per RT berbasis OpenStreetMap; Jadwal Piket Ronda & Check-In Petugas; Surat Pengantar RT Digital (privat pemohon & Ketua RT, PDF A4, TTD digital, dan kode QR verifikasi); Lapor Warga, Buku Tamu 1×24 Jam & Inventaris Aset RT; serta Musyawarah Voting 1-Rumah-1-Suara & Arsip Backup RT.")
    add_body("Dari sisi model bisnis berbasis asumsi konservatif Tahun 1, RuangRT menerapkan skema freemium ramah lingkungan: paket RT Dasar gratis (hingga 30 KK) untuk mempercepat adopsi, diikuti Langganan RT Pro Rp49.000/bulan (setara ±Rp500–Rp1.000 per rumah dari kas RT), Paket Onboarding Digitalisasi Awal Rp150.000/RT, serta Mitra Banner UMKM Sekitar Lingkungan Rp150.000/bulan. Dengan modal awal ramping Rp4.500.000 dan biaya operasional Rp950.000/bulan, titik impas operasional (BEP) tercapai pada 20 RT Pro aktif (Triwulan 2), dengan proyeksi pendapatan Tahun 1 sebesar Rp31.665.000 dan laba bersih operasional Rp20.265.000 (margin 64,0%).")

    # BAB 2
    add_bab("BAB 2", "LATAR BELAKANG DAN MASALAH")
    add_sub("2.1 Konteks Pertumbuhan Permukiman & Digitalisasi Warga di Riau")
    add_body("Kota Pekanbaru merupakan pusat pertumbuhan ekonomi dan permukiman utama di Provinsi Riau. Berdasarkan data resmi Badan Pusat Statistik (BPS) Kota Pekanbaru dan Pemerintah Kota Pekanbaru, wilayah administrasi Kota Pekanbaru mencakup 15 kecamatan, 83 kelurahan, 763 Rukun Warga (RW), dan 3.081 Rukun Tetangga (RT) dengan jumlah penduduk mencapai sekitar 1.192.990 jiwa. Pada skala Provinsi Riau, BPS mencatat sebanyak 1.870 wilayah setingkat desa/kelurahan (termasuk 271 kelurahan) yang tersebar di 12 kabupaten/kota, dengan kawasan perumahan berkembang pesat di koridor Tuah Madani (Panam), Marpoyan Damai, Bukit Raya, Tenayan Raya, Rumbai, hingga wilayah penyangga Kampar dan Siak.")
    add_body("Di sisi lain, Survei Penetrasi Internet Indonesia APJII Tahun 2025 menunjukkan bahwa penetrasi internet nasional telah mencapai 80,66% atau 229,42 juta pengguna, dengan kepemilikan ponsel pintar yang sangat merata pada kepala keluarga usia produktif di kawasan perkotaan Riau. Namun, tingginya konektivitas digital warga tersebut belum diimbangi oleh perangkat tata kelola lingkungan RT/RW yang tertib, transparan, dan terintegrasi.")
    add_sub("2.2 Permasalahan Nyata di Lingkungan RT/RW Pekanbaru & Riau")
    add_body("Berdasarkan observasi langsung tim terhadap praktik administrasi dan keamanan di sejumlah lingkungan RT/RW serta kawasan perumahan di Kota Pekanbaru, teridentifikasi lima persoalan mendasar yang terus berulang:")
    add_bullet("Minimnya Transparansi Kas & Pembukuan Iuran yang Rentan Selisih: ", "Bendahara RT umumnya masih menagih iuran kebersihan/keamanan secara manual atau lewat transfer tanpa pencatatan terpadu. Rekap kas bulanan sering berupa foto buku tulis atau pesan teks di grup WhatsApp sehingga warga sulit memantau saldo kas secara terbuka dan berisiko menimbulkan kecurigaan.", "1.")
    add_bullet("Pengurusan Surat Pengantar Lambat & Rawan Kebocoran Privasi: ", "Warga pekerja sering kesulitan menemui Ketua RT di jam kerja untuk meminta surat pengantar domisili, KTP/KK, atau SKTM. Di sisi lain, pengiriman data KTP/KK melalui grup chat berisiko membuka data pribadi warga kepada pihak yang tidak berkepentingan.", "2.")
    add_bullet("Koordinasi Keamanan, Ronda & Keadaan Darurat Tidak Terstruktur: ", "Saat terjadi situasi mendesak (pencurian, kebakaran, banjir lokal, atau warga butuh bantuan medis), pesan darurat di grup WhatsApp sering tenggelam oleh obrolan harian. Selain itu, jadwal piket ronda kerap tidak tersosialisasi dengan rapi dan belum memiliki catatan kehadiran petugas.", "3.")
    add_bullet("Belum Adanya Peta Rumah Warga & Pencatatan Tamu 1×24 Jam: ", "Pengurus RT baru, petugas ronda, maupun kurir layanan darurat sering tidak mengetahui lokasi pasti rumah warga tertentu—terutama di perumahan baru dengan banyak penyewa/kontrakan—sementara pelaporan tamu menginap 1×24 jam jarang tercatat secara tertib.", "4.")
    add_bullet("Hilangnya Arsip Saat Pergantian Periode Pengurus RT: ", "Karena data warga, inventaris aset RT (tenda, kursi, sound system), dan riwayat keuangan tersebar di ponsel pribadi pengurus lama, setiap pergantian Ketua RT/Bendahara hampir selalu memaksa pengurus baru mendata ulang dari nol.", "5.")

    # BAB 3
    add_bab("BAB 3", "SOLUSI ATAU PRODUK")
    add_sub("3.1 Ekosistem Produk RuangRT (Live, Multi-Tenant & Siap Pakai)")
    add_body("RuangRT menghadirkan solusi digital all-in-one yang menyatukan kebutuhan pengurus RT (Ketua RT, Bendahara, Staf/Keamanan) dan seluruh warga dalam satu platform terisolasi ketat per lingkungan RT (strict multi-tenant isolation) sehingga data RT A tidak pernah bercampur dengan RT B. Seluruh komponen sistem telah dibangun dan berjalan aktif di server produksi:")
    add_bullet("Portal Web & Dashboard RuangRT (https://ruangrt.walworks.my.id): ", "Dibangun dengan React 19, TypeScript, Vite, dan Tailwind CSS dengan pemisahan antarmuka sesuai peran (Ketua RT, Bendahara, Staf, Portal Warga, serta Super Admin pengelola platform), dilengkapi mode terang/gelap dan cetak PDF formal.")
    add_bullet("Aplikasi Mobile Android RuangRT: ", "Tersedia sebagai paket instalasi Android resmi yang langsung dapat diunduh dari halaman depan website dan diperbarui terpusat oleh Super Admin, memudahkan warga menerima pengumuman, memantau peta rumah, check-in ronda, serta menggunakan Walkie-Talkie & SOS Siaga dari genggaman.")
    add_bullet("Backend API, Basis Data & Real-Time Server Mandiri: ", "Ditenagai Express.js, PostgreSQL dengan Drizzle ORM, autentikasi berbasis peran (RBAC), penyimpanan media terverifikasi berupa tautan ringan (server-side uploads), serta WebSocket real-time untuk siaran suara Walkie-Talkie PTT dan peringatan darurat SOS.")
    add_sub("3.2 Inovasi dan Keunggulan Fitur Utama")
    add_caption("Tabel 3.1. Inovasi dan Keunggulan Fitur Utama Ekosistem RuangRT")
    add_data_table(["Modul Inovasi", "Mekanisme Kerja di RuangRT", "Nilai Tambah bagi Warga & RT Riau"], INNOVATIONS_TABLE, font_pt=10)

    # BAB 4
    add_bab("BAB 4", "ANALISIS PASAR DAN PESAING")
    add_sub("4.1 Estimasi Ukuran Pasar (TAM – SAM – SOM) di Riau")
    add_body("Perhitungan peluang pasar disusun merujuk langsung pada statistik resmi BPS Provinsi Riau, BPS Kota Pekanbaru, dan APJII 2025 dengan penetapan target konservatif Tahun 1 agar terukur bagi tim mahasiswa:")
    add_caption("Tabel 4.1. Estimasi Ukuran Pasar (TAM – SAM – SOM) RuangRT di Riau")
    add_data_table(["Tingkat Pasar", "Estimasi Ukuran", "Dasar Data & Asumsi Konservatif"], TAM_SAM_SOM, font_pt=10)
    add_sub("4.2 Analisis Pesaing dan Posisi Kompetitif")
    add_body("Pengelolaan lingkungan RT/RW di Pekanbaru saat ini umumnya mengandalkan kombinasi grup WhatsApp, spreadsheet manual, buku tulis, atau aplikasi pengelolaan perumahan elit (IPL) yang berbiaya tinggi. Tabel berikut membandingkan posisi kompetitif RuangRT secara objektif:")
    add_caption("Tabel 4.2. Perbandingan Posisi Kompetitif RuangRT dengan Alternatif yang Ada")
    add_data_table(["Aspek Layanan", "RuangRT", "Aplikasi Cluster/IPL Umum", "Grup WA & Excel", "Buku Tulis Manual"], COMPETITORS, font_pt=9.5)
    add_sub("4.3 Analisis SWOT Strategis")
    add_bullet("Strengths (Kekuatan): ", "Produk Web dan Android sudah beroperasi nyata secara live di domain mandiri; fitur dirancang utuh mengikuti alur nyata RT/RW Indonesia (dari kas QRIS, surat pengantar PDF+QR+TTD, jadwal ronda, peta rumah per RT, hingga Walkie-Talkie/SOS Siaga); struktur biaya rendah karena dikembangkan penuh oleh tim internal.")
    add_bullet("Weaknesses (Kelemahan): ", "Merek RuangRT masih berada pada tahap pengenalan awal di kalangan pengurus RT/RW Pekanbaru, serta sebagian pengurus RT berusia senior membutuhkan pendampingan singkat saat migrasi data warga awal.")
    add_bullet("Opportunities (Peluang): ", "Pertumbuhan kawasan perumahan baru di Pekanbaru (Panam, Marpoyan, Tenayan, Rumbai) dihuni keluarga muda yang menuntut transparansi kas digital dan keamanan terpadu; dukungan program digitalisasi kelurahan/RT di Riau membuka ruang kolaborasi luas.")
    add_bullet("Threats (Ancaman): ", "Kebiasaan lama menggunakan grup WhatsApp dan pencatatan kertas yang dianggap sudah cukup. Mitigasi: menyediakan paket RT Dasar Gratis (hingga 30 KK), layanan pendampingan input data awal di lokasi, serta tampilan antarmuka sederhana khusus warga non-teknis.")

    # BAB 5
    add_bab("BAB 5", "STRATEGI PEMASARAN")
    add_sub("5.1 Segmentasi, Targeting, dan Positioning (STP)")
    add_body('Segmen pelanggan RuangRT terbagi atas dua kelompok utama yang saling menguatkan: (1) Pengurus RT/RW & Pengelola Perumahan Urban di Riau (Ketua RT, Bendahara, Sekretaris, dan Seksi Keamanan pada lingkungan berkapasitas 30–250 kepala keluarga) yang membutuhkan efisiensi pembukuan, kemudahan cetak surat, serta keamanan lingkungan; dan (2) UMKM Lokal Sekitar Perumahan (air galon, gas, servis AC, laundry, katering, bengkel, Wi-Fi lokal) yang membutuhkan kanal promosi langsung dan terpercaya ke warga sekitar. Positioning RuangRT adalah: "Satu Aplikasi Lengkap untuk RT yang Transparan, Tertib Administrasi, dan Warga yang Selalu Siaga."')
    add_sub("5.2 Strategi Akuisisi RT & Pertumbuhan Organik")
    add_bullet('Strategi "RT Percontohan" per Kelurahan (Land & Expand): ', "Menggandeng 1–2 Ketua RT progresif di tiap klaster perumahan padat Pekanbaru (Tuah Madani/Panam, Marpoyan Damai, Bukit Raya, Rumbai, Tenayan Raya) dengan uji coba gratis dan pendampingan input data awal. Saat satu RT berhasil mempublikasikan laporan kas transparan dan surat ber-QR, RT tetangga dalam RW yang sama terdorong ikut bergabung melalui forum rapat RW.", "1.")
    add_bullet("Viralitas Produk (Product-Led Growth): ", "Setiap surat pengantar yang diterbitkan RuangRT memuat tautan verifikasi QR publik dan nama platform, sementara kode undangan bergabung warga otomatis memperkenalkan RuangRT ke 50–150 kepala keluarga sekaligus dari satu pengurus RT yang mendaftar.", "2.")
    add_bullet("Konten Edukasi Lokal & Demo Langsung: ", "Produksi video pendek (Instagram Reels, TikTok, WhatsApp Status) yang menampilkan simulasi nyata fitur Walkie-Talkie Siaga, cetak surat pengantar RT dalam 1 menit, dan laporan kas transparan anti-curiga yang ditargetkan khusus wilayah Pekanbaru dan Riau.", "3.")
    add_bullet("Kemitraan Pengembang Perumahan & Forum RW: ", "Menawarkan RuangRT sebagai nilai tambah fasilitas digital gratis 3 bulan pertama bagi pengembang perumahan baru maupun paguyuban warga di Pekanbaru dan kabupaten penyangga Riau.", "4.")
    add_sub("5.3 Model Bisnis dan Aliran Pendapatan (Revenue Model)")
    add_caption("Tabel 5.1. Skema Aliran Pendapatan (Revenue Model) RuangRT")
    add_data_table(["Sumber Pendapatan", "Skema Harga", "Manfaat yang Diterima Mitra"], REVENUE_MODEL, font_pt=10)
    add_body("Catatan: Paket RT Dasar (hingga 30 rumah tangga) dan seluruh akses portal warga (cek kas, pengumuman, jadwal ronda, pengajuan surat, lapor warga, voting) tetap 100% gratis bagi warga agar adopsi komunitas berlangsung cepat.", indent=False)

    # BAB 6
    add_bab("BAB 6", "RENCANA OPERASIONAL")
    add_sub("6.1 Alur Operasional Layanan End-to-End")
    add_body("Operasional RuangRT dirancang terotomatisasi pada sistem sehingga dapat dikelola secara efektif oleh tim inti 4 mahasiswa secara paralel dengan kegiatan akademik:")
    add_bullet("Pendaftaran Lingkungan RT & Isolasi Tenant (<10 Menit): ", "Ketua RT mendaftar melalui Web/Android, melengkapi profil RT/RW, kota, dan rekening/QRIS kas resmi. Sistem otomatis membuat ruang kerja terisolasi khusus RT tersebut beserta kode/QR undangan warga.", "1.")
    add_bullet("Onboarding Warga & Pemetaan Rumah: ", "Warga bergabung lewat tautan/QR undangan, melengkapi data rumah, dan menandai titik koordinat GPS rumah pada peta per RT. Pengurus memverifikasi keanggotaan serta menetapkan peran (Bendahara, Staf Keamanan, Warga).", "2.")
    add_bullet("Operasional Harian Terpadu: ", "Bendahara menerbitkan tagihan & memverifikasi pembayaran QRIS; Ketua RT menyetujui surat pengantar PDF+QR bertanda tangan digital; seksi keamanan mengatur jadwal ronda & memantau kanal RuangRT Siaga (Walkie-Talkie/SOS); warga aktif menggunakan Lapor Warga, Buku Tamu, Inventaris, dan Voting.", "3.")
    add_bullet("Dukungan Berkelanjutan & Arsip Periode: ", "Tim menyediakan bantuan cepat via WhatsApp bagi pengurus RT serta fitur ekspor backup lengkap JSON/CSV sehingga seluruh riwayat lingkungan aman saat pergantian pengurus.", "4.")
    add_sub("6.2 Infrastruktur Teknologi, Keamanan & Privasi Data")
    add_body("RuangRT beroperasi pada server produksi berprotokol HTTPS penuh dengan basis data PostgreSQL terstruktur. Arsitektur keamanan menerapkan isolasi multi-tenant berbasis tenantId di seluruh endpoint, otorisasi peran ketat (RBAC) sehingga isi Surat Pengantar hanya dapat diakses pemohon dan Ketua RT, verifikasi tanda tangan digital & foto yang disimpan sebagai tautan file terproteksi (bukan raw base64 di database), pembatasan laju permintaan (rate limiting), serta pencatatan audit log tak dapat dihapus untuk setiap transaksi kas sensitif.")
    add_sub("6.3 Roadmap Operasional 12 Bulan (Tahun 1)")
    add_caption("Tabel 6.1. Roadmap Operasional dan Target Capaian Tahun 1")
    add_data_table(["Periode", "Fokus Operasional & Produk", "Target Capaian Terukur"], ROADMAP, font_pt=10)
    add_sub("6.4 Dampak Sosial dan Ekonomi bagi Provinsi Riau")
    add_bullet("Transparansi & Kerukunan Sosial Warga Riau: ", "Keterbukaan laporan kas iuran, mekanisme voting 1-rumah-1-suara, dan kejelasan tindak lanjut laporan warga meminimalkan konflik internal lingkungan serta memperkuat budaya gotong royong modern.")
    add_bullet("Peningkatan Keamanan Permukiman Berbasis Teknologi: ", "Kombinasi Peta Rumah per RT, Buku Tamu 1×24 Jam, Jadwal Ronda, serta Walkie-Talkie PTT dan tombol SOS darurat membantu mempercepat respons warga dan petugas siskamling terhadap gangguan keamanan maupun bencana lokal.")
    add_bullet("Pemberdayaan Ekonomi UMKM Sekitar Perumahan: ", "Kanal promosi terkurasi pada portal warga membuka pasar hiper-lokal berbiaya terjangkau bagi pelaku usaha kecil di sekitar perumahan Pekanbaru dan Riau sekaligus mendorong literasi pembayaran nontunai QRIS di tingkat rumah tangga.")

    # BAB 7
    add_bab("BAB 7", "RENCANA KEUANGAN")
    add_body("Seluruh proyeksi keuangan pada bab ini disusun menggunakan asumsi konservatif Tahun 1 untuk rintisan digital berskala tim mahasiswa. Karena ekosistem inti Web, Backend Multi-Tenant, RuangRT Siaga, dan Aplikasi Android telah selesai dikembangkan mandiri oleh tim (sweat equity), kebutuhan modal awal difokuskan sepenuhnya pada infrastruktur produksi, publikasi Google Play, serta sosialisasi dan onboarding pengurus RT di Kota Pekanbaru.")
    add_sub("7.1 Kebutuhan Investasi Awal (CAPEX) dan Biaya Operasional Rutin (OPEX)")
    add_caption("Tabel 7.1. Rincian Kebutuhan Investasi Awal (CAPEX)")
    add_data_table(
        ["No", "Komponen Investasi Awal (CAPEX)", "Keterangan", "Nominal"],
        CAPEX,
        total_row=[("Total Kebutuhan Modal Awal (CAPEX)", 3, True), ("Rp4.500.000", 1, True)],
        font_pt=10,
        right_cols={3},
    )
    add_caption("Tabel 7.2. Rincian Biaya Operasional Rutin Bulanan dan Tahunan (OPEX)")
    add_data_table(
        ["No", "Komponen Biaya Operasional Rutin (OPEX)", "Per Bulan", "Per Tahun (12 Bln)"],
        OPEX,
        total_row=[("Total Biaya Operasional (OPEX)", 2, True), ("Rp950.000", 1, True), ("Rp11.400.000", 1, True)],
        font_pt=10,
        right_cols={2, 3},
    )
    add_sub("7.2 Proyeksi Pendapatan dan Arus Kas Tahun 1 (Triwulanan)")
    add_body("Proyeksi pendapatan dihitung secara konservatif dari tiga aliran pendapatan nyata: Langganan RT Pro (Rp49.000/RT/bulan), Paket Onboarding Digitalisasi RT (Rp150.000/RT), dan Mitra Banner UMKM Sekitar Lingkungan (Rp150.000/slot/bulan):")
    add_caption("Tabel 7.3. Proyeksi Pendapatan, OPEX, dan Laba Bersih Tahun 1 (Triwulanan)")
    add_data_table(
        ["Periode", "RT Pro", "Langganan", "Onboarding", "UMKM", "Omzet", "OPEX", "Laba Bersih"],
        PROJECTION,
        total_row=[
            ("Total Proyeksi Tahun 1 (12 Bulan)", 5, True),
            ("Rp31.665.000", 1, True),
            ("Rp11.400.000", 1, True),
            ("Rp20.265.000", 1, True),
        ],
        font_pt=9,
        right_cols={1, 2, 3, 4, 5, 6, 7},
    )
    add_sub("7.3 Analisis Kelayakan Finansial (BEP, Margin & Payback Period)")
    add_bullet("Titik Impas Operasional (Break-Even Point): ", "Dengan OPEX rutin Rp950.000/bulan, bisnis mencapai impas operasional cukup dengan 20 RT Pro aktif (atau kombinasi 14 RT Pro ditambah 2 mitra banner UMKM lokal). Target ini sangat terukur (kurang dari 0,7% dari 3.081 RT di Kota Pekanbaru) dan diproyeksikan tercapai pada Triwulan 2.")
    add_bullet("Profitabilitas Tahun 1: ", "Total proyeksi omzet Tahun 1 sebesar Rp31.665.000 dikurangi total OPEX tahunan Rp11.400.000 menghasilkan laba bersih operasional sebesar Rp20.265.000 (margin laba bersih operasional 64,0%).")
    add_bullet("Pengembalian Modal Awal (Payback Period): ", "Setelah memperhitungkan investasi modal awal sebesar Rp4.500.000, arus kas bersih kumulatif Tahun 1 mencatat surplus Rp15.765.000, dengan perkiraan balik modal penuh tercapai pada awal Triwulan 3 (bulan ke-7 hingga ke-8).")

    # BAB 8
    add_bab("BAB 8", "PROFIL TIM")
    add_body("Tim RuangRT terdiri dari 4 mahasiswa aktif Program Studi Manajemen Informatika (Kelas MI 25), Politeknik LP3I Kampus Pekanbaru yang memiliki pembagian peran teknis, keamanan sistem, tata kelola keuangan, dan operasional lapangan secara terstruktur serta telah terbukti membangun ekosistem Web, Server Real-Time, dan Aplikasi Android RuangRT hingga berjalan aktif secara daring:")
    add_caption("Tabel 8.1. Susunan Anggota dan Pembagian Tugas Tim RuangRT")
    add_data_table(
        ["No", "Nama & NIM", "Peran dalam Tim", "Tanggung Jawab Modul & Operasional"],
        [(no, f"{name}\nNIM {nim}", role, resp) for (no, name, nim, role, resp) in TEAM_MEMBERS],
        font_pt=10,
    )
    add_sub("Daftar Sumber Data dan Referensi")
    for idx, src in enumerate(SOURCES, 1):
        add_bullet("", src, f"{idx}.")

    # LAMPIRAN 1
    add_bab("LAMPIRAN 1", "BUKTI PRODUK LIVE (WEB & ANDROID RUANGRT)")
    add_body("Seluruh tampilan berikut merupakan tangkapan layar asli dari ekosistem RuangRT yang telah aktif beroperasi pada https://ruangrt.walworks.my.id dan aplikasi Android produksi (bukan sekadar desain konsep):", indent=False)
    p_hero = doc.add_paragraph()
    p_hero.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_hero.add_run().add_picture(str(WEB_HERO), width=Cm(14.8))
    add_centered("Gambar L.1 — Portal Web RuangRT (ruangrt.walworks.my.id): beranda publik, informasi transparansi kas, peta, & distribusi APK Android.", size=10, italic=True, space_after=10)

    p_tbl = doc.add_table(rows=2, cols=3)
    p_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    shots = [
        (SCREEN_BERANDA, "Gambar L.2 — Beranda Android RuangRT, Ringkasan Kas Transparan & Menu Cepat."),
        (SCREEN_PETA, "Gambar L.3 — Peta Interaktif Lokasi Rumah Warga Terisolasi per Lingkungan RT."),
        (SCREEN_SIAGA, "Gambar L.4 — RuangRT Siaga: Walkie-Talkie Push-to-Talk & Tombol SOS Darurat."),
    ]
    for i, (img_path, cap) in enumerate(shots):
        p_img = p_tbl.rows[0].cells[i].paragraphs[0]
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_img.add_run().add_picture(str(img_path), width=Cm(4.7))
        p_cap = p_tbl.rows[1].cells[i].paragraphs[0]
        p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p_cap.add_run(cap)
        r.font.name = "Times New Roman"
        r.font.size = Pt(9.5)
        r.italic = True

    # LAMPIRAN 2
    add_bab("LAMPIRAN 2", "BUSINESS MODEL CANVAS (BMC) RUANGRT")
    bmc = doc.add_table(rows=4, cols=5)
    bmc.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(bmc)
    top_headers = ["Key Partners", "Key Activities", "Value Propositions", "Customer Relationships", "Customer Segments"]
    top_bodies = [
        "• Pengurus RT/RW & Forum Ketua RW di Kota Pekanbaru dan Riau.\n• Pengelola/pengembang kawasan perumahan urban & subsidi.\n• UMKM sekitar perumahan (air galon, gas, servis AC, laundry, katering, Wi-Fi lokal).\n• Penyedia infrastruktur cloud, domain, & pembayaran QRIS.",
        "• Pengembangan & pemeliharaan Web, Backend PostgreSQL, WebSocket Siaga, & Android.\n• Sosialisasi & pendampingan onboarding RT percontohan.\n• Pemeliharaan keamanan privasi multi-tenant & backup data.\n• Kurasi mitra UMKM lokal sekitar lingkungan.",
        "Untuk Pengurus RT/RW:\n• Pembukuan kas transparan, verifikasi QRIS, & audit reversal.\n• Surat pengantar PDF A4 ber-QR & TTD digital.\n• Peta rumah per RT, jadwal ronda, inventaris, & arsip backup.\nUntuk Warga:\n• Gratis akses penuh, kas terbuka, ajukan surat dari rumah, voting adil, serta Walkie-Talkie & SOS Siaga.",
        "• Layanan mandiri melalui portal Web & Aplikasi Android.\n• Pendampingan onboarding pengurus RT via WhatsApp & kunjungan awal.\n• Notifikasi cepat tagihan, status surat, pengumuman, & siaga darurat.\n• Pembaruan aplikasi Android berkala & dukungan teknis berkelanjutan.",
        "• Pengurus RT/RW & lingkungan perumahan urban di Kota Pekanbaru (3.081 RT / 763 RW) & Provinsi Riau (1.870 desa/kelurahan).\n• Warga & kepala keluarga di kawasan permukiman Riau.\n• UMKM lokal yang membidik pasar rumah tangga sekitar perumahan.",
    ]
    for i in range(5):
        set_cell_shading(bmc.rows[0].cells[i], "EFEFEF")
        p = bmc.rows[0].cells[i].paragraphs[0]
        r = p.add_run(top_headers[i])
        r.font.name = "Times New Roman"
        r.font.size = Pt(9.5)
        r.bold = True
        pb = bmc.rows[1].cells[i].paragraphs[0]
        pb.paragraph_format.line_spacing = 1.25
        rb = pb.add_run(top_bodies[i])
        rb.font.name = "Times New Roman"
        rb.font.size = Pt(9)

    # Row 2 headers merged
    c_kr = bmc.rows[2].cells[0]
    c_ch = bmc.rows[2].cells[1].merge(bmc.rows[2].cells[2])
    c_cs = bmc.rows[2].cells[3].merge(bmc.rows[2].cells[4])
    for cell, title in [(c_kr, "Key Resources"), (c_ch, "Channels"), (c_cs, "Cost Structure & Revenue Streams")]:
        set_cell_shading(cell, "EFEFEF")
        r = cell.paragraphs[0].add_run(title)
        r.font.name = "Times New Roman"
        r.font.size = Pt(9.5)
        r.bold = True

    b_kr = bmc.rows[3].cells[0]
    b_ch = bmc.rows[3].cells[1].merge(bmc.rows[3].cells[2])
    b_cs = bmc.rows[3].cells[3].merge(bmc.rows[3].cells[4])
    bottom_bodies = [
        (b_kr, "• Platform live Web (ruangrt.walworks.my.id), Backend Multi-Tenant, & Aplikasi Android RuangRT.\n• Modul RuangRT Siaga (PTT, SOS, Radar) & generator PDF+QR surat resmi.\n• Tim inti 4 pengembang Manajemen Informatika."),
        (b_ch, "• Portal Web ruangrt.walworks.my.id & tautan verifikasi QR surat pengantar.\n• Aplikasi Android RuangRT (distribusi APK resmi & Google Play Store).\n• Sosialisasi langsung ke forum RT/RW & pengelola perumahan Pekanbaru.\n• Konten edukasi pendek di Instagram Reels, TikTok, dan grup WhatsApp warga."),
        (b_cs, "Cost Structure: Modal awal Rp4.500.000 (server produksi, domain, Play Console, materi sosialisasi & onboarding awal) + OPEX Rp950.000/bulan.\n\nRevenue Streams: Langganan RT Pro (Rp49.000/RT/bulan atau Rp490.000/tahun), Paket Onboarding Digitalisasi Awal RT (Rp150.000/RT), dan Mitra Banner UMKM Sekitar Lingkungan (Rp150.000/bulan)."),
    ]
    for cell, txt in bottom_bodies:
        p = cell.paragraphs[0]
        p.paragraph_format.line_spacing = 1.25
        r = p.add_run(txt)
        r.font.name = "Times New Roman"
        r.font.size = Pt(9)

    doc.save(str(DOCX_OUT))


def main():
    html_str = build_html()
    weasyprint.HTML(string=html_str, base_url=str(ROOT)).write_pdf(str(PDF_OUT))
    build_docx()
    print(f"Generated PDF : {PDF_OUT} ({PDF_OUT.stat().st_size:,} bytes)")
    print(f"Generated DOCX: {DOCX_OUT} ({DOCX_OUT.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
