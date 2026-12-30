import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.tsx';
import './index.css';

// Load Google Fonts asynchronously after first paint so it never blocks FCP/LCP or violates strict CSP
if (typeof document !== 'undefined' && !document.getElementById('ruangrt-google-fonts')) {
  const loadFonts = () => {
    if (document.getElementById('ruangrt-google-fonts')) return;
    const link = document.createElement('link');
    link.id = 'ruangrt-google-fonts';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=optional';
    document.head.appendChild(link);
  };
  if (typeof window !== 'undefined' && 'requestAnimationFrame' in window) {
    window.requestAnimationFrame(loadFonts);
  } else {
    loadFonts();
  }
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
