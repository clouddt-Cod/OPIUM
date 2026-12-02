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

    if (url.pathname === '/api/tmdb/movie' && req.method === 'GET') {
      const token = readTmdbToken();
      if (!token) {
        res.statusCode = 503;
        res.end(JSON.stringify({ error: 'TMDB token unavailable' }));
        return;
      }
      const id = url.searchParams.get('id') ?? '';
      if (!/^\d+$/.test(id)) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: 'Invalid TMDB id' }));
        return;
      }
      try {
        const upstream = await fetch(
          `https://api.themoviedb.org/3/movie/${id}?append_to_response=credits,keywords`,
          { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } },
        );
        const d = (await upstream.json()) as {
          id?: number;
          title?: string;
          release_date?: string;
          original_language?: string;
          runtime?: number;
          overview?: string;
          poster_path?: string;
          backdrop_path?: string;
          belongs_to_collection?: { name?: string } | null;
          genres?: Array<{ name?: string }>;
          production_companies?: Array<{ name?: string }>;
          keywords?: { keywords?: Array<{ name?: string }> };
          credits?: {
            crew?: Array<{ job?: string; name?: string }>;
            cast?: Array<{ name?: string }>;
          };
        };
        const langMap: Record<string, string> = {
          en: 'English', te: 'Telugu', hi: 'Hindi', ta: 'Tamil', ml: 'Malayalam', kn: 'Kannada',
          ko: 'Korean', ja: 'Japanese', fr: 'French', it: 'Italian', no: 'Norwegian',
          cn: 'Cantonese', zh: 'Mandarin', es: 'Spanish', de: 'German', ru: 'Russian',
        };
        const langCode = (d.original_language ?? '').trim().toLowerCase();
        const language = langCode ? (langMap[langCode] ?? langCode.toUpperCase()) : undefined;
        const director = (d.credits?.crew ?? []).find((c) => c.job === 'Director')?.name;
        const actors = (d.credits?.cast ?? []).slice(0, 4).map((c) => c.name).filter(Boolean);
        const keywords = (d.keywords?.keywords ?? []).map((k) => k.name).filter((k): k is string => Boolean(k));
        const companies = (d.production_companies ?? []).map((c) => c.name ?? '').join(' ').toLowerCase();
        const rawCollection = d.belongs_to_collection?.name
          ? d.belongs_to_collection.name.replace(/\s+Collection$/i, '').trim()
          : undefined;
        const combinedText = `${d.title ?? ''} ${rawCollection ?? ''} ${d.overview ?? ''} ${keywords.join(' ')} ${companies}`.toLowerCase();
        let franchise = rawCollection;
        if (/\bmarvel studios\b|\bmarvel cinematic universe\b|\bavengers\b|\biron man\b|\bspider-man\b|\bguardians of the galaxy\b|\bcaptain america\b|\bthor\b|\bdoctor strange\b|\bblack panther\b|\bant-man\b/.test(combinedText) && /marvel/.test(companies + combinedText)) {
          franchise = 'MCU';
        } else if (/\bdc comics\b|\bdc studios\b|\bdc extended universe\b|\bjustice league\b|\baquaman\b|\bwonder woman\b|\bsuperman\b|\bshazam\b/.test(combinedText) || (/\bdc entertainment\b|\bwarner bros\b/.test(companies) && /\bbatman\b|\bsuperman\b|\bjoker\b|\bwonder woman\b|\bflash\b/.test(combinedText))) {
          franchise = /\bthe dark knight\b|\bbatman begins\b|\bthe dark knight rises\b/.test(combinedText) ? 'The Dark Knight Trilogy' : 'DC';
        } else if (/\bthe matrix\b/.test(combinedText)) {
          franchise = 'The Matrix Trilogy';
        }
        const devotional = /\b(devotional|bhakti|pilgrimage|spiritual awakening|mythology|saint|gospel|messiah|krishna|rama|ramayana|shiva|hanuman|venkateswara|annamayya|kannappa|ramadasu|shirdi sai|om namo|karthikeya|kantara)\b/.test(combinedText);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            tmdbId: d.id ?? Number(id),
            title: d.title,
            year: d.release_date && d.release_date.length >= 4 ? Number(d.release_date.slice(0, 4)) : undefined,
            director,
            runtime: d.runtime || undefined,
            language,
            actors,
            franchise,
            devotional,
            keywords,
            genres: (d.genres ?? []).map((g) => g.name).filter(Boolean),
            synopsis: d.overview || undefined,
            posterPath: d.poster_path || undefined,
            backdropPath: d.backdrop_path || undefined,
          }),
        );
      } catch {
        res.statusCode = 502;
        res.end(JSON.stringify({ error: 'TMDB details proxy error' }));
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
