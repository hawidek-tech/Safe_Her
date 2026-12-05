# SafeHer

**Her Voice. Her Safety. Her Future.**
A multilingual, privacy-centred platform for reporting gender-based violence (GBV) and reaching support in Ethiopia.
BRUH-Enat Women’s Tech Innovation Hackathon 2026 — Track 1: Reporting GBV & Accessing Support.

> SafeHer is **not an emergency service**. It never contacts police, family or organisations automatically.
> In danger: **991** (police) · **907** (ambulance) · **939** (fire) — confirm locally.
> This repository runs in **DEMO mode**: all people, organisations and responders are fictional, and all messaging is simulated.

## Survivor journey
1. Understand the help available (landing, safety information, digital safety, assistant).
2. Decide whether to report: confidential, linked or anonymous, with or without an account.
3. Find services: directory (category/region/city/language filters, verification labels) and Nearby Help (distances computed on the device).
4. Decide what to share: a referral preview shows exactly which fields go to the organisation.
5. Follow up privately; withdraw consent at any time.
6. In an emergency: SOS (hold or triple-tap), SafeWord voice phrase, Quick Settings / Action Button shortcuts (reference code), or USSD/SMS/IVR from a basic phone — optionally asking one **verified** responder nearby.

## Status at a glance
| Capability | Status |
|---|---|
| Auth, sessions, roles (Survivor, Org staff, Admin, Responder applicant/volunteer/support worker) | ✅ implemented + tested |
| Confidential & anonymous reporting (web, no-account public form, USSD/SMS keypad reports) | ✅ |
| Support directory, Nearby Help Finder (list + schematic map), organisation portal & staff view | ✅ |
| Consent-based referrals with preview, audit and withdrawal | ✅ |
| Emergency SOS: race-safe, honest per-contact statuses, location/area opt-in with expiring link, cancel/resolve | ✅ |
| SafeWord (voice phrase) with test mode | ✅ in supporting browsers, foreground only |
| Verified responder network: application → verification → availability → matching → single acceptance → portal | ✅ (all responders fictional; dispatch simulated) |
| Safety plan (encrypted), digital GBV safety guidance, optional encrypted audio evidence | ✅ |
| USSD / SMS / IVR | ✅ simulators · ⛔ live telecom needs a partner |
| SMS / push / voice delivery to contacts | ⚠️ simulated (adapters written, untested live) |
| 4 languages (English, አማርኛ, Afaan Oromoo, ትግርኛ), read-aloud, high contrast, text size, reduced motion | ✅ (non-English drafts need native review) |
| Native Android/iOS | ⚠️ reference source only, not compiled |

Details: [integration status](docs/integrations/INTEGRATION_STATUS.md) · [platform limitations](docs/limitations/PLATFORM_LIMITATIONS.md).

## Architecture
React 19 + TypeScript + Vite + Tailwind v4 frontend · Express + TypeScript + Prisma + MySQL backend · Socket.IO realtime · Zod validation · provider adapters for SMS/push/voice/IVR/AI/storage. See [docs/architecture/overview.md](docs/architecture/overview.md).

```
SafeHer/
├── backend/   Express API · prisma/ (schema, 5 migrations, seed) · tests/ (108 integration tests)
├── frontend/  React app · src/i18n (typed dictionaries + ext/) · src/test (62 unit tests)
├── e2e/       browser scenarios A–G (puppeteer-core + local Chrome)
├── mobile/    Kotlin / Swift reference integrations
└── docs/      audit · architecture · api · security · testing · deployment · integrations · limitations
```

## Prerequisites
Node.js ≥ 20 · MySQL 8+ · (for e2e) Google Chrome.

## Setup
```bash
# 1. Database (choose your own password)
mysql -u root -e "CREATE DATABASE safeher CHARACTER SET utf8mb4;
  CREATE DATABASE safeher_test CHARACTER SET utf8mb4;
  CREATE USER 'safeher'@'localhost' IDENTIFIED BY 'change-me';
  GRANT ALL ON safeher.* TO 'safeher'@'localhost';
  GRANT ALL ON safeher_test.* TO 'safeher'@'localhost';"

# 2. Backend
cd backend
cp ../.env.example .env      # fill DATABASE_URL, TEST_DATABASE_URL and generate secrets (commands inside)
npm install
npx prisma generate
npx prisma migrate deploy    # applies all migrations; safe on existing data
npm run db:seed              # fictional demo data (idempotent; NEVER in production)
npm run dev                  # http://localhost:4000 — prints a readiness report

# 3. Frontend (new terminal)
cd frontend && npm install && npm run dev   # http://localhost:5173
```
npm ≥ 11 may warn that install scripts were skipped. Running `npx prisma generate` as above covers it.

## Demo accounts (fictional)
| Role | Email | Password |
|---|---|---|
| Survivor | `demo@safeher.demo` (second survivor: `demo2@safeher.demo`) | `SafeHerDemo2026` |
| Organisation — Demo Tesfa Legal Aid / Demo Meskerem Health | `org@safeher.demo` / `clinic@safeher.demo` | `SafeHerOrg2026` |
| Verified responder (volunteer / support worker) | `volunteer@safeher.demo` / `worker@safeher.demo` | `SafeHerResp2026` |
| Responder applicant (not yet verified) | `applicant@safeher.demo` | `SafeHerResp2026` |
| Admin | `admin@safeher.demo` | `SafeHerAdmin2026` |

### 5-minute demo path
1. Landing → **Report anonymously** (no account) → keep the code and key → **Track a report**.
2. Sign in as the survivor → **Settings**: turn on *verified responder assistance* → **Emergency SOS**: tick location, type an area, tap SOS 3× → watch honest per-contact statuses (*Simulated*).
3. In another browser, sign in as `volunteer@safeher.demo` → **Responder portal** → accept the request → the survivor sees who is helping.
4. Survivor → **Support services** → a demo organisation → referral preview → consent → `org@safeher.demo` accepts and adds a note.
5. **Feature-phone demo** → USSD, SMS and IVR tabs.
6. Admin → responder verification, call-back queue, reports (reason-gated), audit log, system health.

## Commands
| Where | Command | Purpose |
|---|---|---|
| backend | `npm run dev` / `npm run build && npm start` | develop / production |
| backend | `npm test` | 108 integration tests (empties the `_test` DB only) |
| backend | `npm run typecheck` | types |
| backend | `npx prisma migrate deploy` · `npm run db:seed` | migrate / seed |
| frontend | `npm run dev` · `npm run build` · `npm test` | develop / build / 62 unit tests |
| e2e | `npm install && npm test` | scenarios A–G (both servers running) |

## Documentation
**Launch pack:** [Readiness audit](docs/launch/SAFEHER_LAUNCH_READINESS_AUDIT.md) · [Feature status](docs/launch/SAFEHER_FEATURE_STATUS.md) · [Security findings](docs/launch/SAFEHER_SECURITY_FINDINGS.md) · [Privacy & safety review](docs/launch/SAFEHER_PRIVACY_AND_SAFETY_REVIEW.md) · [Deployment checklist](docs/launch/SAFEHER_PRODUCTION_DEPLOYMENT_CHECKLIST.md) · [Pilot test plan](docs/launch/SAFEHER_PILOT_TEST_PLAN.md)

[Initial audit](docs/audit/INITIAL_AUDIT.md) · [Security audit 2026-12-05](docs/audit/SECURITY_AUDIT_2026-12-05.md) · [Error tracker](docs/audit/ERROR_TRACKER.md) · [Architecture](docs/architecture/overview.md) · [API](docs/api/endpoints.md) · [Security review](docs/security/SECURITY_REVIEW.md) · [Privacy model](docs/security/PRIVACY_MODEL.md) · [Threat model](docs/security/THREAT_MODEL.md) · [Testing](docs/testing/testing.md) · [Deployment](docs/deployment/DEPLOYMENT.md) · [Integrations](docs/integrations/INTEGRATION_STATUS.md) · [Limitations](docs/limitations/PLATFORM_LIMITATIONS.md) · [Mobile](mobile/README.md)

## Known limitations before production
Live telecom and push providers, real verified organisations and responders (with partner vetting), native-speaker review of the translations, KMS-based key management, a shared rate-limit store for multiple instances, a penetration test, a data-protection impact assessment, and device testing with screen readers.
