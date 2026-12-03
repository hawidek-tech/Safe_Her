# Architecture

```
 Smartphone browser / PWA ──HTTPS──▶  Express API ──Prisma──▶ MySQL
   React + i18n + SW            │        │  services/  (business logic)
   Socket.IO client ◀──WS───────┘        │  integrations/ sms · push · voice · ai · storage
                                         │  realtime/ (Socket.IO rooms: user, org, admins)
 Basic phone ─USSD/SMS─▶ Telecom aggregator ─POST + X-Gateway-Key─▶ /api/gateways/*
 Emergency contact ◀─SMS / push─ adapters          /track/:token (public, expiring)
```

## Backend layering
`routes/index.ts` (wiring + middleware only) → `controllers/` (HTTP in/out) → `services/` (rules,
DB access, consent, audit) → `integrations/` (provider adapters). Validation is Zod
(`validators/schemas.ts`), errors are centralised (`middleware/error.ts`) and every response is
`{ success, data }` or `{ success: false, error: { code, message, details? } }`.

## SOS sequence
1. Client: SOS gesture → optional countdown (cancellable) → location requested *only if the user ticked “include my location”* (never blocks the alert; at most 4 s, otherwise attached later).
2. `POST /api/emergencies` → event `ACTIVATED`; if location consented: share token (stored as SHA-256 hash), encrypted coordinates, `LOCATION_SHARING` consent record.
3. Event `PROCESSING`; `notifyContacts` fans out one `NotificationAttempt` per contact × channel, each isolated (one failure never blocks others).
4. Attempt statuses come only from provider results: `QUEUED → ACCEPTED/SENT → DELIVERED/FAILED`. `DELIVERED` is set **only** by a delivery receipt (webhook, or the simulator emitting a receipt through the same handler).
5. Event status is derived: any delivered → `DELIVERED`; any accepted/sent → `NOTIFICATION_SENT`; all failed / no contacts → `FAILED` (UI shows 991/907).
6. Cancel / resolve → token revoked, follow-up message only to contacts actually reached.
7. Re-activation while an alert is live returns the existing event (no duplicate alerts).

## Data model (Prisma)
Role, User, Session, EmergencyContact, DeviceSettings, VoiceTriggerSettings, EmergencyEvent,
LocationUpdate, AudioEvidence, NotificationAttempt, ConsentRecord, GBVReport, SupportOrganization,
Referral, ReferralUpdate, AdminAuditLog. See `backend/prisma/schema.prisma` for comments on each.

## Frontend
- `contexts/` Auth, Preferences (accessibility), Emergency (SOS lifecycle, live updates via socket with 4 s polling fallback, continued location updates while sharing).
- `i18n/` typed dictionaries — TypeScript fails the build if any language misses a key.
- `layouts/` Public & Dashboard (role-based navigation; Quick Exit always visible; Esc×2 shortcut).
- Staff portals are lazy-loaded so survivors never download admin/charting code.
- `public/sw.js` caches the app shell and static assets — **never** API responses.

## Verified responder network
```
apply (public) ─▶ RESPONDER_APPLICANT (no access)
admin: VERIFY_IDENTITY ─▶ SET_TRAINING(COMPLETED) ─▶ APPROVE ─▶ VERIFIED_VOLUNTEER / SUPPORT_WORKER (expires; RENEW)
                                                   └▶ SUSPEND / REVOKE ─▶ back to applicant, sessions revoked, open requests cancelled
SOS with assistance opted-in ─▶ offerToResponders():
   eligible = approved ∧ unexpired ∧ trained ∧ available ∧ (within RADIUS of the fix ∨ serves the typed area)
   rank: speaks the survivor's language, then distance ─▶ ≤ RESPONDER_MAX_OFFERS OFFERED (rounded km only)
accept ─▶ lock the event row ─▶ first wins (ACCEPTED), the rest EXPIRED, later accepts 409
assigned responder sees alias, area, location while ACCEPTED/EN_ROUTE/SUPPORTING; cancel/resolve closes access
```

## Feature-phone channels
USSD (`CON`/`END` text menus), SMS keywords and IVR share `featurePhone.service.ts`. They never assume GPS, create anonymous keypad reports (numeric reference + PIN), and queue call-backs that admins work from the call-back page.

## Modes
`APP_MODE` (demo | production) drives the DEMO banner, demo credentials on the login page, simulator availability and startup warnings. `/api/system/status` exposes it to the UI.
