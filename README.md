# OPIUM (The Screening Room)

A personal 3D cinema archive and screening log designed in warm cream (`#F8E7C9`) and deep emerald (`#064E3B`), built for `$0/month` on Cloudflare Workers and D1.

## Features

- **Curved 3D Collector Salon:** Drift smoothly through your watched films and watchlist using mouse wheel, drag, touch swipe, or arrow keys.
- **Physical Movie Books and Optical Discs:** Open any film to bring it forward, slide out its collector optical disc, and flip the hardcover book 180 degrees to inspect your rating, watch dates, screening format, companion note, and private note.
- **Live TMDB Poster Matching and Apple Notes Import:** Search TMDB through a server-side proxy or paste raw movie lists from Apple Notes with rewatch detection.
- **Multi-User Rooms and Phone Sync:** Anyone can create a personal handle and passphrase to maintain their own isolated archive across phone and desktop, powered by Cloudflare D1.
- **Index, Journal, and Archive:** Search across your library, run `Pick tonight's film`, browse screenings grouped by month and director, export or restore JSON backups, and share a read-only `?u=username` link with private notes stripped.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, Dexie (IndexedDB), Fontsource (`Instrument Serif` + `Hanken Grotesk`), Lucide icons
- **Backend (`$0/month`):** Cloudflare Workers + Static Assets + Cloudflare D1 SQLite

## Local Development

1. Place your TMDB Read Access Token in a local `TMDB_TOKEN.env` file at the project root (ignored by `.gitignore`).
2. Install dependencies and start the app:

```powershell
npm install
npm run build
npm run preview
```

Open `http://127.0.0.1:4173/` for owner mode, or `http://127.0.0.1:4173/?view=public` for read-only visitor mode.

## Deploy to Cloudflare Workers + D1

1. **Authenticate Wrangler** (or export a scoped `CLOUDFLARE_API_TOKEN` with `Workers Scripts: Edit` and `D1: Edit`):

```powershell
npx wrangler login
```

2. **Create the D1 database** and copy the returned `database_id` into `wrangler.jsonc`:

```powershell
npx wrangler d1 create screening-room-db
```

3. **Create the SQLite tables:**

```powershell
npx wrangler d1 execute screening-room-db --remote --file=worker/schema.sql
```

4. **Build and deploy:**

```powershell
npm run build
npx wrangler deploy
```

5. **Set Worker secrets (`TMDB_TOKEN` and `SESSION_HMAC_KEY`):**

```powershell
(Get-Content TMDB_TOKEN.env -Raw).Trim() | npx wrangler secret put TMDB_TOKEN
npx wrangler secret put SESSION_HMAC_KEY
```

(`SESSION_HMAC_KEY` can be any long random secret string used to sign `HttpOnly` session cookies.)

6. Open your deployed `.workers.dev` URL on desktop or phone, click **Sign in** (top right) or **Archive -> Create room / Sign in**, pick a handle and passphrase, and your films will sync automatically to your isolated D1 rows. Share `https://your-app.workers.dev/?u=yourhandle` so friends can view your read-only shelf without seeing your private notes.

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming availability credits JustWatch.
