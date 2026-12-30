/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import {
  setActiveTenantHeader,
  subscribeAuthState,
  type AuthSessionUser,
} from './lib/firebase.ts';
import { AuthLanding } from './components/AuthLanding.tsx';

const AuthenticatedApp = React.lazy(() => import('./AuthenticatedApp.tsx'));
const AuthPage = React.lazy(() => import('./components/AuthPage.tsx').then((m) => ({ default: m.AuthPage })));
const NewsDetailPage = React.lazy(() => import('./components/NewsDetailPage.tsx').then((m) => ({ default: m.NewsDetailPage })));
const VerifyLetterPage = React.lazy(() => import('./components/VerifyLetterPage.tsx').then((m) => ({ default: m.VerifyLetterPage })));

const RouteFallback: React.FC = () => (
  <div className="min-h-screen bg-[#F5F7F4] flex items-center justify-center p-6">
    <div className="text-sm font-medium text-[#52605A]">Memuat RuangRT...</div>
  </div>
);

const NewsDetailRoute: React.FC<{
  onNavigateHome: () => void;
  onNavigateLogin: () => void;
}> = ({ onNavigateHome, onNavigateLogin }) => {
  const { slug = '' } = useParams<{ slug: string }>();
  return (
    <NewsDetailPage
      slug={slug}
      onNavigateHome={onNavigateHome}
      onNavigateLogin={onNavigateLogin}
    />
  );
};

const VerifyLetterRoute: React.FC<{ onBackHome: () => void }> = ({ onBackHome }) => {
  const { code = '' } = useParams<{ code: string }>();
  return <VerifyLetterPage code={code} onBackHome={onBackHome} />;
};

const PublicRouter: React.FC<{ initialInviteCode: string | null }> = ({ initialInviteCode }) => {
  const navigate = useNavigate();

  const navigateTo = useCallback(
    (nextPath: string) => {
      navigate(nextPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate],
  );

  return (
    <React.Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route
          path="/"
          element={
            <AuthLanding
              initialInviteCode={initialInviteCode}
              onOpenAuthPage={(mode) => navigateTo(mode === 'register' ? '/daftar' : '/masuk')}
              onOpenNews={(slug) => navigateTo(`/berita/${slug}`)}
            />
          }
        />
        <Route
          path="/masuk"
          element={
            <AuthPage
              initialMode="login"
              initialInviteCode={initialInviteCode}
              onNavigateHome={() => navigateTo('/')}
            />
          }
        />
        <Route
          path="/daftar"
          element={
            <AuthPage
              initialMode="register"
              initialInviteCode={initialInviteCode}
              onNavigateHome={() => navigateTo('/')}
            />
          }
        />
        <Route
          path="/berita/:slug"
          element={
            <NewsDetailRoute
              onNavigateHome={() => navigateTo('/')}
              onNavigateLogin={() => navigateTo('/masuk')}
            />
          }
        />
        <Route
          path="/verifikasi-surat/:code"
          element={<VerifyLetterRoute onBackHome={() => navigateTo('/')} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </React.Suspense>
  );
};

export default function App() {
  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const initialInviteCode =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('invite')
      : null;

  useEffect(() => {
    const unsub = subscribeAuthState((user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setActiveTenantHeader(null);
      }
    });
    return () => unsub();
  }, []);

  if (!authReady) {
    return <RouteFallback />;
  }

  if (!authUser) {
    return <PublicRouter initialInviteCode={initialInviteCode} />;
  }

  return (
    <React.Suspense fallback={<RouteFallback />}>
      <AuthenticatedApp authUser={authUser} initialInviteCode={initialInviteCode} />
    </React.Suspense>
  );
}
