import 'dotenv/config';
import fs from 'fs';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { apiRouter } from './src/server/routes.ts';
import { UPLOADS_DIR } from './src/server/uploadRoutes.ts';
import { attachSiagaWebSocketServer } from './src/server/siagaWs.ts';
import { startSiagaEscalationScheduler } from './src/server/siagaEscalation.ts';
import { startRondaReminderScheduler } from './src/server/rondaRoutes.ts';
import { ensureCommunityTables } from './src/server/communityBootstrap.ts';
import { ensureSuperAdminFromEnv } from './src/server/bootstrapSuperAdmin.ts';
import { resolveUserFromToken } from './src/middleware/auth.ts';
import {
  getMediaCookieFromRequest,
  resolvePublicBaseUrl,
  securityHeadersMiddleware,
  verifyMediaToken,
} from './src/server/security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function requirePrivateUploadAccess(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  // Public landing news, app mockup images, and RT emblems stay readable without auth
  if (
    req.path.startsWith('/news/') ||
    req.path.startsWith('/mockups/') ||
    req.path.startsWith('/rt-logos/')
  ) {
    next();
    return;
  }

  const mediaCookie = getMediaCookieFromRequest(req);
  if (mediaCookie && verifyMediaToken(mediaCookie)) {
    next();
    return;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      try {
        const resolved = await resolveUserFromToken(token);
        if (resolved?.dbUser?.isActive) {
          next();
          return;
        }
      } catch {
        // Fall through to 401
      }
    }
  }

  res.status(401).json({
    error: { code: 'UNAUTHORIZED', message: 'Autentikasi diperlukan untuk melihat berkas ini.' },
  });
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT || process.env.SERVER_PORT) || 3000;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '32kb' }));

  // Serve uploaded images safely: public only for /uploads/news/*, authenticated for receipts/private uploads
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  app.use(
    '/uploads',
    requirePrivateUploadAccess,
    express.static(UPLOADS_DIR, {
      maxAge: '7d',
      dotfiles: 'deny',
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Disposition', 'inline');
        res.setHeader('Cache-Control', 'private, max-age=604800');
      },
    }),
  );

  // Mount REST API & Siaga WebSocket server
  app.use('/api/v1', apiRouter);
  attachSiagaWebSocketServer(httpServer);
  startSiagaEscalationScheduler();
  startRondaReminderScheduler();
  void ensureCommunityTables().catch((err) => {
    console.warn('[community] Deferred table bootstrap (will retry on first request):', err?.message || err);
  });
  void ensureSuperAdminFromEnv().catch((err) => {
    console.warn('[auth] Deferred superadmin bootstrap:', err?.message || err);
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    const distIndexHtml = fs.readFileSync(path.join(distPath, 'index.html'), 'utf8');
    // Pre-rendered static Hero shell for "/" so FCP & LCP paint on the very first HTML packet
    // before React hydrates, matching AuthLanding's exact layout for zero CLS.
    const LANDING_HERO_SHELL = `<div class="min-h-[100svh] w-full overflow-x-clip bg-[#F5F7F4] text-[#202925] flex flex-col"><header class="sticky top-0 z-30 bg-[#F4F7F4]/95 border-b border-[#DCE5E0]/70"><div class="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-6"><a href="#top" class="font-bold text-lg tracking-tight text-[#173C35]">RuangRT</a><div class="flex items-center gap-2"><span class="hidden sm:inline-flex items-center justify-center min-h-[42px] px-5 py-2 rounded-xl bg-[#173C35] text-white text-sm font-semibold">Masuk Aplikasi</span></div></div></header><main id="main-content" class="flex-1"><section id="top" class="relative overflow-hidden bg-[#173C35] text-white"><picture><source media="(max-width: 767px)" srcset="/assets/hero-neighborhood-mobile.webp" type="image/webp" /><source srcset="/assets/hero-neighborhood.webp" type="image/webp" /><img src="/assets/hero-neighborhood.jpg" alt="Suasana lingkungan perumahan warga yang asri" width="1200" height="675" fetchpriority="high" decoding="async" class="absolute inset-0 h-full w-full object-cover object-center scale-[1.01]" /></picture><div class="absolute inset-0 bg-gradient-to-b from-[#13332C]/82 via-[#173C35]/78 to-[#122E28]/88" aria-hidden="true"></div><div class="relative z-10 max-w-4xl mx-auto px-5 sm:px-8 py-16 sm:py-24 lg:py-28 text-center flex flex-col items-center space-y-5 sm:space-y-6"><h1 class="text-[clamp(1.9rem,4.6vw,3.6rem)] font-bold tracking-[-0.025em] text-white leading-[1.12] max-w-3xl">Lingkungan lebih rukun, kas transparan, dan warga selalu siaga.</h1><p class="text-sm sm:text-lg text-white/90 max-w-[56ch] leading-relaxed">Catat iuran dan buku kas RT secara terbuka, petakan rumah warga, atur jadwal ronda, hingga koordinasi darurat lewat Walkie-Talkie &amp; SOS dalam satu aplikasi.</p><div class="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 pt-1 w-full sm:w-auto max-w-xs sm:max-w-none"><span class="min-h-[46px] px-6 py-3 rounded-xl bg-white text-[#173C35] text-sm font-bold text-center">Mulai Kelola RT</span><span class="min-h-[46px] px-6 py-3 rounded-xl border border-white/40 bg-white/12 text-white text-sm font-semibold text-center">Masuk / Coba Demo</span></div><div class="pt-3 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5 text-[11px] sm:text-xs font-medium text-white/90"><span class="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/10 px-3 py-1"><span class="w-3.5 h-3.5 inline-block shrink-0" aria-hidden="true"></span>Kas &amp; Iuran Transparan</span><span class="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/10 px-3 py-1"><span class="w-3.5 h-3.5 inline-block shrink-0" aria-hidden="true"></span>Walkie-Talkie &amp; SOS</span><span class="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/10 px-3 py-1"><span class="w-3.5 h-3.5 inline-block shrink-0" aria-hidden="true"></span>Jadwal Piket Ronda</span><span class="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/10 px-3 py-1"><span class="w-3.5 h-3.5 inline-block shrink-0" aria-hidden="true"></span>Peta Rumah Warga</span></div></div></section></main></div>`;
    app.use(
      express.static(distPath, {
        index: false,
        dotfiles: 'allow',
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('/llms.txt')) {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          } else if (normalized.endsWith('/robots.txt')) {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          } else if (normalized.endsWith('/sitemap.xml')) {
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          } else if (normalized.includes('/.well-known/') && normalized.endsWith('.json')) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          } else if (normalized.includes('/assets/') && /\-[a-zA-Z0-9_-]{6,}\.(js|css|woff2?)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(webp|jpg|jpeg|png|svg|ico|mp3|woff2?)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
        },
      }),
    );
    app.get('*', (req, res) => {
      // Never return SPA HTML for missing machine-readable or static asset files
      if (
        req.path.startsWith('/.well-known/') ||
        req.path.startsWith('/assets/') ||
        /\.(txt|xml|json|js|css|map|ico|png|jpg|jpeg|webp|svg|woff2?|apk)$/i.test(req.path)
      ) {
        res.status(404).type('text/plain; charset=utf-8').send('Not Found');
        return;
      }
      const publicBaseUrl = resolvePublicBaseUrl(req);
      const safePath = (req.path.startsWith('/') ? req.path : '/').replace(/["'<>&]/g, '');
      let html = distIndexHtml
        .replace(/https:\/\/ruangrt\.walworks\.my\.id\/og-ruangrt\.jpg/g, `${publicBaseUrl}/og-ruangrt.jpg`)
        .replace(
          /<meta property="og:url" content="[^"]*"\s*\/?>/,
          `<meta property="og:url" content="${publicBaseUrl}${safePath}" />`,
        )
        .replace(
          /<link rel="canonical" href="[^"]*"\s*\/?>/,
          `<link rel="canonical" href="${publicBaseUrl}${safePath}" />`,
        );
      if (req.path === '/') {
        html = html.replace('<div id="root"></div>', `<div id="root">${LANDING_HERO_SHELL}</div>`);
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(html);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: {
          server: httpServer,
        },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RuangRT server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
