import React, { useEffect, useState } from 'react';
import { Calendar, MapPin } from 'lucide-react';
import { MotionCard, WordRevealTitle } from './MotionPrimitives.tsx';

interface NewsItem {
  id: string;
  slug?: string;
  category: string;
  date?: string;
  eventDate?: string | null;
  location: string | null;
  title: string;
  summary: string;
  coverImageUrl?: string | null;
}

const FALLBACK_NEWS: NewsItem[] = [
  {
    id: 'kerja-bakti',
    slug: 'kerja-bakti',
    category: 'Kegiatan Warga',
    date: 'Minggu, 15 Des 2026',
    location: 'Lapangan Blok B',
    title: 'Kerja Bakti Pembersihan Saluran Air & Taman',
    summary: 'Warga bersama pengurus membersihkan drainase menjelang musim hujan serta merapikan area bermain anak.',
  },
  {
    id: 'posyandu',
    slug: 'posyandu',
    category: 'Kesehatan',
    date: 'Rabu, 18 Des 2026',
    location: 'Balai Warga RT 04',
    title: 'Jadwal Posyandu Balita & Pemeriksaan Lansia',
    summary: 'Layanan penimbangan balita, imunisasi rutin, serta cek tekanan darah gratis untuk warga lanjut usia.',
  },
  {
    id: 'ronda',
    slug: 'ronda',
    category: 'Keamanan',
    date: 'Setiap Malam, 22.00 WIB',
    location: 'Pos Kamling Utama',
    title: 'Pembaruan Jadwal Ronda & Koordinasi RuangRT Siaga',
    summary: 'Pembagian giliran jaga malam antar blok dan uji coba komunikasi cepat antar petugas ronda.',
  },
];

export const CommunityNewsSection: React.FC<{
  onOpenNews?: (slug: string) => void;
}> = ({ onOpenNews }) => {
  const [items, setItems] = useState<NewsItem[]>(FALLBACK_NEWS);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/news')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.news?.length > 0) {
          setItems(json.news);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return (
    <section id="kabar" className="scroll-mt-20 max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2E765D]">
            Kabar Lingkungan
          </p>
          <WordRevealTitle
            as="h2"
            text="Kegiatan & Informasi Warga"
            className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#173C35]"
          />
        </div>
        <p className="text-sm text-[#52605A] max-w-md">
          Catatan kegiatan, jadwal rutin, dan kabar terbaru dari lingkungan warga.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {items.map((item, idx) => (
          <MotionCard key={item.id} delay={idx * 0.08}>
            <article
              onClick={() => item.slug && onOpenNews?.(item.slug)}
              className={`h-full rukunin-card-interactive rukunin-card-info rukunin-motif-community rounded-2xl border bg-white overflow-hidden flex flex-col justify-between ${
                item.slug && onOpenNews ? 'cursor-pointer' : ''
              }`}
            >
              {item.coverImageUrl && (
                <img
                  src={item.coverImageUrl}
                  alt={item.title}
                  className="w-full h-44 object-cover"
                />
              )}
              <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <span className="inline-block rounded-full bg-[#E8F1EE] px-3 py-1 text-xs font-semibold text-[#173C35]">
                    {item.category}
                  </span>
                  <h3 className="text-lg font-bold text-[#202925] leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#52605A] leading-relaxed">
                    {item.summary}
                  </p>
                </div>
                <div className="pt-4 border-t border-[#E2E8F0] flex flex-col gap-1.5 text-xs text-[#52605A]">
                  {(item.eventDate || item.date) && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#2E765D]" />
                      {item.eventDate || item.date}
                    </span>
                  )}
                  {item.location && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#2E765D]" />
                      {item.location}
                    </span>
                  )}
                </div>
              </div>
            </article>
          </MotionCard>
        ))}
      </div>
    </section>
  );
};
