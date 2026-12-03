import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { handleApiRequest } from './worker/api.ts';
import { SadaqaRepository } from './worker/repository.ts';
import { createNodeSqlExecutor } from './worker/nodeSqliteAdapter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Local preview SQLite file (gitignored — production runs on Cloudflare Durable Objects SQLite)
const DEV_DATA_DIR = path.resolve(__dirname, '.local-dev');
const DEV_DB_FILE = path.join(DEV_DATA_DIR, 'sadaqa-dev.sqlite');

async function startServer() {
  if (!fs.existsSync(DEV_DATA_DIR)) {
    fs.mkdirSync(DEV_DATA_DIR, { recursive: true });
  }

  const { executor } = createNodeSqlExecutor(DEV_DB_FILE);
  const repo = new SadaqaRepository(executor);

  let sheetOpQueue: Promise<unknown> = Promise.resolve();
  const runSerialized = <T,>(task: () => Promise<T>): Promise<T> => {
    const run = sheetOpQueue.then(task, task);
    sheetOpQueue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  };

  const app = express();

  // Route ALL /api/* requests through the exact same Cloudflare Worker API handler
  app.use('/api', express.raw({ type: '*/*', limit: '10mb' }), async (req, res) => {
    try {
      const protocol = req.protocol || 'http';
      const host = req.get('host') || 'localhost:3000';
      const targetUrl = `${protocol}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) {
          value.forEach((v) => headers.append(key, v));
        } else if (typeof value === 'string') {
          headers.set(key, value);
        }
      }

      const method = req.method.toUpperCase();
      const hasBody = method !== 'GET' && method !== 'HEAD';
      const body = hasBody && Buffer.isBuffer(req.body) && req.body.length > 0 ? new Uint8Array(req.body) : undefined;

      const webRequest = new Request(targetUrl, {
        method,
        headers,
        body,
      });

      const webResponse = await handleApiRequest(webRequest, repo, {
        adminPassword: process.env.ADMIN_PASSWORD,
        runSerialized,
      });

      res.status(webResponse.status);
      webResponse.headers.forEach((val, key) => {
        res.setHeader(key, val);
      });

      const responseBuffer = Buffer.from(await webResponse.arrayBuffer());
      res.send(responseBuffer);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Errore interno del server.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Team Sadaqa local dev server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
