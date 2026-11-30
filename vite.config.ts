import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POSTER_PATH_ALLOWLIST = /^w(185|342|780|1280)\/[a-zA-Z0-9]+\.(jpg|png|webp)$/;

function readTmdbToken(): string | undefined {
  if (process.env.TMDB_TOKEN?.trim()) {
    return process.env.TMDB_TOKEN.trim();
  }
  const envPath = path.join(__dirname, 'TMDB_TOKEN.env');
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8').trim();
    if (raw) {
      return raw.includes('=') ? raw.split('=').slice(1).join('=').trim() : raw;
    }
  }
  return undefined;
}

function attachMediaProxyMiddleware(
  middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void },
) {
  middlewares.use(async (req, res, next) => {
    const rawUrl = req.url ?? '/';
    const url = new URL(rawUrl, 'http://127.0.0.1');

    if (url.pathname.startsWith('/api/poster/') && req.method === 'GET') {
      const subPath = url.pathname.slice('/api/poster/'.length);
      if (!POSTER_PATH_ALLOWLIST.test(subPath)) {
        res.statusCode = 400;
        res.end('Invalid poster path');
        return;
      }
      try {
        const upstream = await fetch(`https://image.tmdb.org/t/p/${subPath}`);
        if (!upstream.ok) {
          res.statusCode = upstream.status;
          res.end('Poster unavailable');
          return;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        res.statusCode = 200;
        res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=2592000');
        res.end(buf);
      } catch {
        res.statusCode = 502;
        res.end('Poster proxy error');
      }
      return;
    }

    if (url.pathname.startsWith('/api/tmdb/') && req.method === 'GET') {
      const token = readTmdbToken();
      if (!token) {
        res.statusCode = 503;
        res.end(JSON.stringify({ error: 'TMDB token unavailable' }));
        return;
      }
      const query = url.searchParams.get('query') ?? '';
      const year = url.searchParams.get('year') ?? '';
      const tmdbUrl = new URL('https://api.themoviedb.org/3/search/movie');
      tmdbUrl.searchParams.set('query', query);
      if (year) tmdbUrl.searchParams.set('year', year);
      try {
        const upstream = await fetch(tmdbUrl.toString(), {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        });
        const text = await upstream.text();
        res.statusCode = upstream.status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(text);
      } catch {
        res.statusCode = 502;
        res.end(JSON.stringify({ error: 'TMDB proxy error' }));
      }
      return;
    }

    next();
  });
}

function tmdbLocalProxyPlugin(): Plugin {
  return {
    name: 'screening-room-tmdb-proxy',
    configureServer(server) {
      attachMediaProxyMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMediaProxyMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), tmdbLocalProxyPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[/\\](?:react|react-dom|scheduler)[/\\]/,
              priority: 30,
            },
          ],
        },
      },
    },
  },
});
