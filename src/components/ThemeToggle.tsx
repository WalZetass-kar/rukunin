import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export const ThemeToggle: React.FC<{
  className?: string;
  variant?: 'light' | 'sidebar';
}> = ({ className = '', variant = 'light' }) => {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('rukunin_theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
      window.localStorage.setItem('rukunin_theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('rukunin_theme', 'light');
    }
  }, [dark]);

  const variantClass =
    variant === 'sidebar'
      ? 'rukunin-sidebar-icon-btn min-h-[40px] min-w-[40px] inline-flex items-center justify-center p-2 rounded-xl border border-[#CBE0D5] bg-white/75 text-[#284C42] hover:bg-white transition-colors'
      : 'rukunin-theme-toggle-btn min-h-[40px] min-w-[40px] inline-flex items-center justify-center p-2 rounded-xl border border-[#DCE6E1] bg-[#FCFDFC] text-[#284C42] hover:bg-[#EFF5F2] transition-colors';

  return (
    <button
      type="button"
      onClick={() => setDark((prev) => !prev)}
      aria-label={dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
      title={dark ? 'Mode Terang' : 'Mode Gelap'}
      className={`${variantClass} ${className}`}
    >
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};
