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
      const html = distIndexHtml
        .replace(/https:\/\/ruangrt\.walworks\.my\.id\/og-ruangrt\.jpg/g, `${publicBaseUrl}/og-ruangrt.jpg`)
        .replace(
          /<meta property="og:url" content="[^"]*"\s*\/?>/,
          `<meta property="og:url" content="${publicBaseUrl}${safePath}" />`,
        )
        .replace(
          /<link rel="canonical" href="[^"]*"\s*\/?>/,
          `<link rel="canonical" href="${publicBaseUrl}${safePath}" />`,
        );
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
