import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Calendar, ChevronDown, MapPin } from 'lucide-react';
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
  tenantName?: string | null;
}

const FALLBACK_NEWS: NewsItem[] = [
  {
    id: 'sample-kerja-bakti',
    category: 'Kegiatan Warga',
    date: 'Setiap Akhir Pekan',
    location: 'Area Lingkungan RT',
    title: 'Kerja Bakti Pembersihan Saluran Air & Taman',
    summary: 'Contoh kabar kegiatan warga — saat pengurus RT memublikasikan kabar resmi, contoh ini otomatis digantikan oleh berita asli RT Anda.',
  },
  {
    id: 'sample-posyandu',
    category: 'Kesehatan',
    date: 'Jadwal Bulanan RT',
    location: 'Balai Warga',
    title: 'Jadwal Posyandu Balita & Pemeriksaan Lansia',
    summary: 'Layanan penimbangan balita, imunisasi rutin, serta cek tekanan darah gratis untuk warga lanjut usia.',
  },
  {
    id: 'sample-ronda',
    category: 'Keamanan',
    date: 'Setiap Malam, 22.00 WIB',
    location: 'Pos Kamling Utama',
    title: 'Pembaruan Jadwal Ronda & Koordinasi RuangRT Siaga',
    summary: 'Pembagian giliran jaga malam antar blok dan koordinasi cepat antar petugas ronda menggunakan RuangRT Siaga.',
  },
];

export const CommunityNewsSection: React.FC<{
  onOpenNews?: (slug: string) => void;
}> = ({ onOpenNews }) => {
  const [items, setItems] = useState<NewsItem[]>(FALLBACK_NEWS);
  const [isSampleMode, setIsSampleMode] = useState(true);
  const [selectedTenant, setSelectedTenant] = useState<string>('ALL');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/v1/news')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && Array.isArray(json?.news) && json.news.length > 0) {
          setItems(json.news);
          setIsSampleMode(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const tenantList = useMemo(() => {
    if (isSampleMode) return [];
    const set = new Set<string>();
    for (const item of items) {
      if (item.tenantName) set.add(item.tenantName);
    }
    return Array.from(set);
  }, [isSampleMode, items]);

  const filteredItems = useMemo(() => {
    if (isSampleMode || selectedTenant === 'ALL') return items;
    return items.filter((item) => item.tenantName === selectedTenant);
  }, [isSampleMode, items, selectedTenant]);

  const visibleItems = showAll ? filteredItems : filteredItems.slice(0, 6);

  return (
    <section id="kabar" className="scroll-mt-20 max-w-6xl mx-auto px-5 sm:px-8 py-16 lg:py-20">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#2E765D]">
              Kabar Lingkungan
            </p>
            {isSampleMode && (
              <span className="rounded-full border border-[#D4E2DA] bg-[#F4F8F5] px-2 py-0.5 text-[10px] font-semibold text-[#52605A]">
                Contoh Tampilan
              </span>
            )}
          </div>
          <WordRevealTitle
            as="h2"
            text="Kegiatan & Informasi Warga"
            className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#173C35]"
          />
        </div>
        <p className="text-sm text-[#52605A] max-w-md">
          {isSampleMode
            ? 'Pratinjau katalog kabar warga. Begitu pengurus RT menerbitkan kabar resmi, postingan asli otomatis menggantikan contoh ini.'
            : 'Catatan kegiatan, jadwal rutin, dan kabar terbaru resmi dari masing-masing RT terdaftar.'}
        </p>
      </div>

      {tenantList.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 mb-6">
          <button
            type="button"
            onClick={() => {
              setSelectedTenant('ALL');
              setShowAll(false);
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              selectedTenant === 'ALL'
                ? 'bg-[#173C35] text-white'
                : 'bg-white border border-[#D4E2DA] text-[#52605A] hover:bg-[#F4F8F5]'
            }`}
          >
            Semua RT ({items.length})
          </button>
          {tenantList.map((rtName) => (
            <button
              key={rtName}
              type="button"
              onClick={() => {
                setSelectedTenant(rtName);
                setShowAll(false);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                selectedTenant === rtName
                  ? 'bg-[#173C35] text-white'
                  : 'bg-white border border-[#D4E2DA] text-[#52605A] hover:bg-[#F4F8F5]'
              }`}
            >
              {rtName}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {visibleItems.map((item, idx) => {
          const canOpen = Boolean(!isSampleMode && item.slug && onOpenNews);
          return (
            <MotionCard key={item.id} delay={Math.min(idx, 5) * 0.06}>
              <article
                onClick={() => canOpen && item.slug && onOpenNews?.(item.slug)}
                className={`h-full rukunin-card-interactive rukunin-card-info rukunin-motif-community rounded-2xl border bg-white overflow-hidden flex flex-col justify-between ${
                  canOpen ? 'cursor-pointer' : ''
                }`}
              >
                {item.coverImageUrl && (
                  <img
                    src={item.coverImageUrl}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-44 object-cover"
                  />
                )}
                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-block rounded-full bg-[#E8F1EE] px-3 py-1 text-xs font-semibold text-[#173C35]">
                        {item.category}
                      </span>
                      {item.tenantName && !isSampleMode && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#D4E2DA] bg-[#F8FBF9] px-2.5 py-1 text-[11px] font-medium text-[#2E765D]">
                          <Building2 className="w-3 h-3" />
                          {item.tenantName}
                        </span>
                      )}
                    </div>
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
          );
        })}
      </div>

      {!isSampleMode && filteredItems.length > 6 && (
        <div className="mt-8 text-center">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4E2DA] bg-white px-4 py-2.5 text-xs font-semibold text-[#173C35] hover:bg-[#F4F8F5] transition-colors"
          >
            <span>{showAll ? 'Tampilkan Lebih Ringkas' : `Lihat Semua Kabar (${filteredItems.length})`}</span>
            <ChevronDown className={`w-4 h-4 transition-transform ${showAll ? 'rotate-180' : ''}`} />
          </button>
        </div>
      )}
    </section>
  );
};
