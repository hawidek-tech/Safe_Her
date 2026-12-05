# Deploying the SafeHer API on Vercel (separate backend project)

Demo mode only (fictional data, simulated SMS/USSD/IVR). Never paste secrets into chat, issues or commits.

```
Browser ──► Vercel frontend project (Root Directory: frontend)
              ├─ static app
              └─ /api/*  ── rewrite (same origin: cookies stay SameSite=Strict) ──►  Vercel backend project
                                                                                     (Root Directory: backend)
                                                                                     api/index.js  → Express app
                                                                                     api/cron/retention.js (daily)
                                                                                     ──► hosted MySQL (TLS)
```

The frontend must keep calling `/api` on **its own origin** and let Vercel rewrite it. Calling the backend's
`*.vercel.app` URL directly from the browser would make the session cookie cross-site, and it would be dropped.

## What changes on Vercel compared with a long-running server

| Piece | Long-running server (`npm start`) | Vercel backend |
|---|---|---|
| HTTP API | `src/server.ts` | `api/index.js` (same Express app from `dist/`) |
| Socket.IO live updates | yes | **no** (serverless functions cannot hold connections). `/socket.io` returns 404; the frontend's `useRealtime` fails silently and pages update on reload/refetch. |
| Retention + responder-offer expiry | hourly timer | **Vercel Cron**, `api/cron/retention.js`, protected by `CRON_SECRET`. Hobby plan: once a day (`0 3 * * *`). On Pro, change the schedule to `0 * * * *` to match the hourly server. |
| Audio evidence | local encrypted disk (`AUDIO_STORAGE_MODE=local`) | **private S3-compatible bucket** (`AUDIO_STORAGE_MODE=s3`: AWS S3, Cloudflare R2, …). Files are AES-256-GCM encrypted by the API before upload. `local` is refused at startup on Vercel (read-only, per-instance filesystem). Without a bucket use `disabled`: uploads get an honest 503. Vercel caps a request body at **4.5 MB**, so set `AUDIO_MAX_BYTES=4194304`; longer recordings are refused. |
| Rate limits | in memory, one process | in memory **per function instance**: weaker, because instances do not share counters. |
| Migrations | `npx prisma migrate deploy` before start | run automatically in the **Production** build only (`scripts/vercel-build.mjs`; additive, never a reset). Set `SKIP_DB_MIGRATIONS=true` to run them by hand. |

## 1. Database
Use a hosted MySQL reachable from the internet with TLS (e.g. TiDB Cloud Serverless, Aiven, or a managed MySQL).
`localhost` does not work from Vercel. Add a small pool size for serverless:

`mysql://USER:PASS@HOST:PORT/safeher?sslaccept=strict&connection_limit=5`

If the existing deployment already stores data in this database, reuse **the same** `DATA_ENCRYPTION_KEY` and
`HASH_PEPPER`; new values make the existing encrypted fields unreadable.

## 2. Create the backend project (does not touch the frontend project)
Dashboard: **Add New → Project → Import** `hawidek-tech/Safe_Her`.
- Project name: e.g. `safeher-api`
- Root Directory: `backend`
- Framework Preset: **Other**. Install, build and output are read from `backend/vercel.json`:
  install `npm ci --include=dev`, build `npm run vercel-build`, output `public`.
- Settings → Git → Production Branch: `main`.
- Do **not** pick the "Express" preset or point Vercel at `src/server.ts`: `server.ts` calls `listen()` and starts
  Socket.IO, which a serverless function cannot run. The entry is `api/index.js`.
- Settings → Functions → Region: the one closest to the database.
- Settings → Deployment Protection: leave the **production** domain unprotected, or the frontend's rewrite gets
  Vercel's login page instead of the API.

## 3. Environment variables (Production)
Enter them in Settings → Environment Variables. Never commit them.

| Key | Value |
|---|---|
| `DATABASE_URL` | hosted MySQL URL from step 1 |
| `DATA_ENCRYPTION_KEY` | `openssl rand -base64 32` (or the existing one). Keep an offline copy. |
| `HASH_PEPPER` | `openssl rand -base64 32` (or the existing one). Keep an offline copy. |
| `JWT_SECRET` | `openssl rand -base64 48` |
| `GATEWAY_SHARED_SECRET` | `openssl rand -hex 32` |
| `CRON_SECRET` | `openssl rand -hex 32` (Vercel sends it to the cron job) |
| `FRONTEND_ORIGIN` | the frontend's production URL, e.g. `https://safe-her.vercel.app` |
| `PUBLIC_APP_URL` | same as `FRONTEND_ORIGIN` |
| `NODE_ENV` | `production` |
| `APP_MODE` | `demo` |
| `ENABLE_SIMULATOR` | `true` |
| `COOKIE_SECURE` | `true` |
| `TRUST_PROXY` | `true` |
| `TRUST_PROXY_HOPS` | `1` (verify in step 6) |
| `AUDIO_STORAGE_MODE` | `s3` (or `disabled` until a bucket exists) |
| `S3_BUCKET` | private bucket name (block all public access) |
| `S3_REGION` | AWS region, or `auto` for R2 |
| `S3_ENDPOINT` | empty for AWS; `https://<account-id>.r2.cloudflarestorage.com` for R2 |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | a key limited to that bucket (Get/Put/DeleteObject) |
| `AUDIO_MAX_BYTES` | `4194304` (Vercel request-body limit is 4.5 MB) |

The first production deployment also needs the demo data once. From your computer, with the hosted URL in a local,
uncommitted shell variable: `cd backend; $env:DATABASE_URL="<hosted url>"; npm run db:seed` (upserts only).

## 4. CLI alternative
```powershell
npm i -g vercel
vercel login
cd backend
vercel link          # create a NEW project, e.g. safeher-api; never pick the frontend project
vercel env add DATABASE_URL production   # repeat for every key in step 3
vercel deploy --prod
```

## 5. Point the frontend at the backend
The frontend calls `/api` on its own origin. In `frontend/vercel.json`, add the API rewrite **before** the
single-page-app catch-all (order matters; today every `/api` call is answered with `index.html`):

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://<backend-project>.vercel.app/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

No `/socket.io` rewrite is needed: live updates are off on Vercel. Nothing else in the frontend project changes.
Commit, push and let the frontend project redeploy.

## 6. Verify (fictional data only)
```powershell
$env:BASE="https://<frontend-url>"; node scripts/smoke-deploy.mjs
```
Then check by hand:
- `https://<backend-url>/api/health` returns `{"success":true,"data":{"status":"ok"}}`.
- `/api/system/status` shows `mode: demo`, `audioAvailable: false`.
- Sign in on the frontend; the session survives a reload (cookie set through the rewrite).
- Deployment → Functions logs: no `Invalid environment configuration`, no secret values.
- Settings → Cron Jobs: run `/api/cron/retention` once; it must return `success: true`.
- Rate-limit keying: send a few failed logins from two different networks. If one network's failures lock out the
  other, the backend sees the frontend proxy's IP instead of the client's. Then adjust `TRUST_PROXY_HOPS` and do not
  share the URL until it is fixed (shared keys could block SOS requests).
