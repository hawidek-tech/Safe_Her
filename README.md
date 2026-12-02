# SafeHer

**Her Voice. Her Safety. Her Future.**
A multilingual, privacy-centred safety and support platform for women and girls in Ethiopia.
BRUH-Enat Women’s Tech Innovation Hackathon 2026 — Track 1: Reporting GBV & Accessing Support.

> SafeHer is **not an emergency service**. It never contacts police, family or organisations
> automatically. In danger: **991** (police), **907** (ambulance), **939** (fire) — confirm locally.

---

## What works today

| Area | Status |
|---|---|
| Registration, login, logout, server-revocable sessions, role-based routes (Survivor / Organisation / Admin) | ✅ implemented + tested |
| Emergency SOS: hold-to-send, triple-tap, cancellable countdown, real per-contact notification statuses, cancel / “I’m safe” follow-ups | ✅ |
| Location sharing: opt-in per alert, encrypted at rest, expiring tracking link, stops on cancel/resolve | ✅ |
| Trusted contacts (max 5): add / edit / pause / delete / SMS verification code, per-contact channels and location permission | ✅ |
| Optional audio recording: separate consent, visible recording state, magic-byte validated upload, AES-256-GCM encrypted files, owner-only access, 30-day auto-deletion | ✅ |
| Voice phrase activation: foreground-only (Web Speech API), visible mic indicator, phrase encrypted | ✅ where the browser supports it |
| Confidential GBV reports: 8 categories, optional description (encrypted), linked or anonymous (code + access key), consent screen | ✅ |
| Support directory: search, category & region filters, verification labels, demo records always labelled “Demo — not a real organisation” | ✅ |
| Referrals: server-generated preview of exactly what is shared, explicit consent, org accept/decline/progress, survivor withdrawal revokes access | ✅ |
| Organisation portal & Admin dashboard (aggregate analytics, small-cell suppression, audited sensitive access, audit log) | ✅ |
| 4 languages (English, አማርኛ, Afaan Oromoo, ትግርኛ) across the whole UI, read-aloud, voice dictation | ✅ (non-English = draft translations, need native-speaker review) |
| Offline safety information (service worker + saved directory copy) | ✅ (production build) |
| Responsible assistant: curated multilingual answers by default; optional Claude provider with strict rules and safe fallback | ✅ curated; AI provider needs an API key |
| SMS / USSD feature-phone access | ✅ gateway endpoints + clearly-labelled simulator; **live telecom not connected** |
| SMS / push / voice-call delivery to contacts | ⚠️ **Simulated** until provider credentials are added (adapters written) |
| Native Android / iOS | ⚠️ Reference Kotlin/Swift source only — see [`mobile/README.md`](mobile/README.md) |

Nothing is presented as live when it is simulated: alerts, settings, the admin dashboard and the
simulator all show a **Simulated** badge.

## Tech stack
- **Frontend:** React 19 + TypeScript, Vite, Tailwind CSS v4, React Router, Axios, React Hook Form + Zod, Lucide, Recharts, Socket.IO client. Self-hosted fonts (Fraunces, Plus Jakarta Sans, Noto Sans Ethiopic) — no third-party requests.
- **Backend:** Node.js + Express + TypeScript, Prisma ORM, MySQL 8/9, Socket.IO, Zod, Helmet, express-rate-limit, bcrypt, JWT (in httpOnly cookie, backed by a revocable session row), multer.
- **Mobile (reference):** Kotlin (Quick Settings tile, foreground voice service, FCM), Swift (App Intent / Action Button).

## Repository layout
```
SafeHer/
├── backend/            Express API, Prisma schema, migrations, seed, tests
│   ├── prisma/         schema.prisma · migrations/ · seed.ts
│   ├── src/            config · controllers · middleware · routes · services · validators · integrations · realtime · utils
│   └── tests/          41 integration tests (Vitest + Supertest, real MySQL test DB)
├── frontend/           React app
│   └── src/            components · layouts · pages · routes · hooks · contexts · services · i18n · styles · types · test
├── mobile/             android/ (Kotlin) · ios/ (Swift) — reference source
├── docs/               architecture · api · security · testing
└── .env.example
```

## Quick start (local)

**Prerequisites:** Node.js ≥ 20, MySQL 8+ (e.g. `brew install mysql && brew services start mysql`).

```bash
# 1. Database (adjust the password)
mysql -u root -e "CREATE DATABASE safeher CHARACTER SET utf8mb4;
  CREATE DATABASE safeher_test CHARACTER SET utf8mb4;
  CREATE USER 'safeher'@'localhost' IDENTIFIED BY 'change-me';
  GRANT ALL ON safeher.* TO 'safeher'@'localhost';
  GRANT ALL ON safeher_test.* TO 'safeher'@'localhost';
  GRANT ALL ON \`prisma_migrate_shadow_db%\`.* TO 'safeher'@'localhost';
  GRANT CREATE, DROP ON *.* TO 'safeher'@'localhost';"

# 2. Backend
cd backend
cp ../.env.example .env        # fill DATABASE_URL, TEST_DATABASE_URL and generate the secrets (commands are in the file)
npm install
npx prisma generate
npx prisma migrate deploy      # or: npm run db:migrate (dev, creates new migrations)
npm run db:seed                # fictional demo data
npm run dev                    # http://localhost:4000

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                    # http://localhost:5173  (proxies /api and /socket.io to :4000)
```

> npm ≥ 11 may warn that install scripts were skipped (`allow-scripts`). That is fine: run `npx prisma generate` manually as above.

### Demo accounts (fictional data)
| Role | Email | Password |
|---|---|---|
| Survivor | `demo@safeher.demo` | `SafeHerDemo2026` (phone +251911000001) |
| Organisation (Demo: Tesfa Legal Aid) | `org@safeher.demo` | `SafeHerOrg2026` |
| Organisation (Demo: Meskerem Health) | `clinic@safeher.demo` | `SafeHerOrg2026` |
| Admin | `admin@safeher.demo` | `SafeHerAdmin2026` |

The demo survivor has two contacts: one whose simulated SMS is **delivered**, and one ending in
`0000` whose simulated SMS **fails** — so the honest status display can be demonstrated.

### Suggested demo path
1. Sign in as the survivor → **Emergency SOS** → tap SOS three times → watch the countdown, then
   per-contact statuses move Queued → Accepted → Delivered / Failed (labelled *Simulated*).
2. **Feature-phone demo** → Dial → `1` (English) → `1` → `1` to trigger an alert by USSD.
3. **My reports → New report** (try *Anonymous*) → note the reference code and one-time access key.
4. **Support services** → a demo organisation → *Request a referral* → review exactly what is shared → consent.
5. Sign in as `org@safeher.demo` → open the case → Accept / add a note → the survivor sees it.
6. Sign in as admin → analytics, verification, reports (viewing content requires a reason and is audited) → Audit log.

## Commands
| Where | Command | What |
|---|---|---|
| backend | `npm run dev` | API with reload |
| backend | `npm test` | 41 integration tests against `TEST_DATABASE_URL` (must end in `_test`; it is emptied) |
| backend | `npm run typecheck` / `npm run build` | type-check / compile to `dist/` |
| backend | `npm run db:seed` | (re)seed fictional data — idempotent |
| frontend | `npm run dev` | dev server |
| frontend | `npm test` | 16 unit tests (i18n completeness, SOS gestures, voice matching, demo labels, quick exit) |
| frontend | `npm run build` | type-check + production build (enables the service worker) |

## Configuration
All configuration is environment-based; see [`.env.example`](.env.example). The server refuses to
start with missing/weak secrets. Secrets never reach the frontend.

## Deployment (outline)
1. MySQL 8 managed instance; set `DATABASE_URL`; run `npx prisma migrate deploy` then (optionally) the seed **only for demos**.
2. Backend: `npm ci && npm run build && npm start` behind HTTPS (reverse proxy such as Nginx/Caddy). Set `NODE_ENV=production`, `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `ENABLE_SIMULATOR=false`, real secrets, `FRONTEND_ORIGIN` and `PUBLIC_APP_URL`.
3. Frontend: `npm ci && npm run build`; serve `frontend/dist` from the **same origin** as the API (e.g. proxy `/api` and `/socket.io` to the backend) so the SameSite=Strict session cookie works. Serve `index.html` for unknown paths (SPA fallback).
4. Persist `AUDIO_STORAGE_DIR` on encrypted storage (or replace `SecureStorage` with an S3-compatible adapter) and back up `DATA_ENCRYPTION_KEY` securely — losing it makes encrypted fields unrecoverable.
5. Configure gateway callbacks (below) with the `X-Gateway-Key` header.

## External integrations — what is needed to go live
| Integration | Status | Needed |
|---|---|---|
| SMS (alerts, verification codes, SMS keywords) | Adapter for Africa’s Talking written, **untested live**; simulator active | Account, funded wallet, approved sender ID for Ethiopia, set `SMS_PROVIDER=africastalking`, `AT_*`; configure delivery-report URL `POST /api/gateways/sms/delivery` and inbound URL `POST /api/gateways/sms/inbound` with header `X-Gateway-Key` |
| USSD | Endpoint `POST /api/gateways/ussd` (aggregator convention: `sessionId, serviceCode, phoneNumber, text` → `CON`/`END`), **no shortcode** | Shortcode from Ethio telecom / Safaricom Ethiopia via an aggregator; partnership agreement |
| Push to contacts | FCM HTTP v1 adapter, untested live | Firebase project, service account (OAuth token), contact app; APNs key for iOS |
| Voice calls to contacts | Simulated only | Voice provider (e.g. Africa’s Talking Voice) adapter |
| AI assistant | Curated (default). Claude adapter (`AI_PROVIDER=anthropic`, model `claude-opus-5-5`) | `ANTHROPIC_API_KEY`; data-processing review before sending survivor text to any AI provider |
| Maps | Tracking page links to OpenStreetMap; no tiles embedded | Optional map tile provider |
| Verified organisations | Only fictional demo records exist | Partnership + due-diligence process; admins verify real records |

## Known limitations (honest list)
- Websites cannot listen in the background or detect power-button presses; voice activation works only while the page is open and is browser-dependent (best in Chrome/Edge; Amharic/Oromo/Tigrinya recognition is limited).
- Offline mode gives safety information only; alerts, location and referrals need a connection (the UI says so and offers 991/907 and SMS HELP).
- Translations for Amharic, Afaan Oromoo and Tigrinya are drafts and must be reviewed by native speakers with GBV expertise before launch.
- Emergency contacts are not app users yet: push requires a future contact app; the `pushToken` field is in place.
- Rate limiting uses in-memory stores — use a shared store (e.g. Redis) when running more than one API instance.
- No penetration test or legal/privacy-law review has been performed yet.

More detail: [`docs/architecture`](docs/architecture/overview.md) · [`docs/api`](docs/api/endpoints.md) · [`docs/security`](docs/security/security-privacy.md) · [`docs/testing`](docs/testing/testing.md)
