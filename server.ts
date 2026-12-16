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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT || process.env.SERVER_PORT) || 3000;

  app.set('trust proxy', true);
  app.use(express.json({ limit: '2mb' }));

  // Serve uploaded images as public /uploads/... links
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '7d' }));

  // Mount REST API & Siaga WebSocket server
  app.use('/api/v1', apiRouter);
  attachSiagaWebSocketServer(httpServer);
  startSiagaEscalationScheduler();

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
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
    console.log(`Rukunin server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
