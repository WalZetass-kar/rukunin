import React, { useEffect, useState } from 'react';
import { ArrowLeft, Calendar, MapPin, User } from 'lucide-react';
import { RukuninLogo } from './RukuninLogo.tsx';

export interface NewsArticleDetail {
  id: string;
  title: string;
  slug: string;
  category: string;
  summary: string;
  content: string;
  coverImageUrl: string | null;
  galleryImageUrls?: string[];
  location: string | null;
  eventDate: string | null;
  publishedAt: string;
  authorName: string | null;
}

export const NewsDetailPage: React.FC<{
  slug: string;
  onNavigateHome: () => void;
  onNavigateLogin: () => void;
}> = ({ slug, onNavigateHome, onNavigateLogin }) => {
  const [article, setArticle] = useState<NewsArticleDetail | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/v1/news/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Berita tidak ditemukan.');
        return res.json();
      })
      .then((json) => {
        if (active) {
          setArticle(json.article);
          setActivePhotoIndex(0);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat berita.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <div className="min-h-screen bg-[#F5F7F4] text-[#202925] flex flex-col">
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#173C35]"
          >
            <RukuninLogo />
            <span>Rukunin</span>
          </button>
          <button
            type="button"
            onClick={onNavigateLogin}
            className="px-4 py-2 rounded-lg bg-[#173C35] text-white text-xs font-semibold hover:bg-[#1f4f46]"
          >
            Masuk Aplikasi
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-5 sm:px-8 py-10">
        <button
          type="button"
          onClick={onNavigateHome}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#173C35] hover:text-[#2E765D] mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Kabar Warga
        </button>

        {loading ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 space-y-4 animate-pulse">
            <div className="h-6 w-32 bg-[#E2E8F0] rounded" />
            <div className="h-9 w-3/4 bg-[#E2E8F0] rounded" />
            <div className="h-64 w-full bg-[#E2E8F0] rounded-xl" />
          </div>
        ) : error || !article ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center space-y-3">
            <h1 className="text-xl font-bold text-[#173C35]">Berita Tidak Ditemukan</h1>
            <p className="text-sm text-[#52605A]">{error || 'Artikel mungkin sudah dihapus atau belum diterbitkan.'}</p>
          </div>
        ) : (
          <article className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
            {(() => {
              const allPhotos: string[] = [];
              if (article.coverImageUrl) allPhotos.push(article.coverImageUrl);
              for (const g of article.galleryImageUrls ?? []) {
                if (g && !allPhotos.includes(g)) allPhotos.push(g);
              }
              if (allPhotos.length === 0) return null;
              const currentSrc = allPhotos[activePhotoIndex] ?? allPhotos[0];
              return (
                <div>
                  <img
                    src={currentSrc}
                    alt={article.title}
                    className="w-full h-64 sm:h-80 object-cover"
                  />
                  {allPhotos.length > 1 && (
                    <div className="px-6 pt-3 flex items-center gap-2 overflow-x-auto">
                      {allPhotos.map((src, idx) => (
                        <button
                          key={`${idx}-${src.slice(0, 20)}`}
                          type="button"
                          onClick={() => setActivePhotoIndex(idx)}
                          className={`w-16 h-12 rounded-lg overflow-hidden border-2 shrink-0 transition-all ${
                            idx === activePhotoIndex
                              ? 'border-[#173C35] opacity-100'
                              : 'border-transparent opacity-65 hover:opacity-100'
                          }`}
                        >
                          <img src={src} alt={`Galeri ${idx + 1}`} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
            <div className="p-6 sm:p-10 space-y-6">
              <span className="inline-block rounded-full bg-[#E8F1EE] px-3 py-1 text-xs font-semibold text-[#173C35]">
                {article.category}
              </span>

              <h1 className="text-2xl sm:text-3xl font-bold text-[#173C35] leading-tight">
                {article.title}
              </h1>

              <div className="flex flex-wrap gap-4 text-xs text-[#52605A] pb-6 border-b border-[#E2E8F0]">
                {article.eventDate && (
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#2E765D]" />
                    {article.eventDate}
                  </span>
                )}
                {article.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#2E765D]" />
                    {article.location}
                  </span>
                )}
                {article.authorName && (
                  <span className="inline-flex items-center gap-1.5">
                    <User className="w-4 h-4 text-[#2E765D]" />
                    Ditulis oleh {article.authorName}
                  </span>
                )}
              </div>

              <p className="text-base font-medium text-[#202925] leading-relaxed">
                {article.summary}
              </p>

              <div className="text-sm sm:text-base text-[#3F4A45] leading-relaxed whitespace-pre-line">
                {article.content}
              </div>
            </div>
          </article>
        )}
      </main>
    </div>
  );
};
