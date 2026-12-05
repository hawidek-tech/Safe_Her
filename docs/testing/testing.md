# Testing

All tests use fictional data. Results below are from the run on 2026-12-05.

| Suite | Command | Result |
|---|---|---|
| Backend integration (Vitest + Supertest, real MySQL `_test` DB) | `cd backend && npm test` | **108 / 108 passed** (incl. migrations, idempotency receipts, security-audit regressions, deletion policy, password/SafeWord rules) |
| Frontend unit (Vitest + Testing Library) | `cd frontend && npm test` | **62 / 62 passed** (incl. drafts, deletion wording, landing awareness card, voice cancel countdown, honest basic-phone status) |
| End-to-end browser scenarios A–G (headless Chrome) | `cd e2e && npm install && npm test` (servers running, demo seed) | **7 / 7 passed, 0 console errors** |
| Type checks | `npm run typecheck` (backend) · `npx tsc -b` (frontend) | 0 errors |
| Production builds | `npm run build` in both | succeed |
| Fresh-DB migration + seed (run twice) | `prisma migrate deploy` + seed on a new empty DB | 3 migrations applied; seed idempotent |
| Existing-DB migration | applied to the populated dev DB | row counts unchanged (users 5, events 6, reports 4, referrals 4, …) |
| Lint | `npx oxlint src` (frontend) | 0 errors, 26 style warnings (React Compiler hints) |

## Backend suites
- **auth** — registration, hashing, consent, validation, duplicates, uniform login errors, logout revocation, CSRF, role permissions, deactivation.
- **emergency** — contacts (encryption, verification, ownership), SOS lifecycle, honest statuses, location consent and expiry, cancellation, duplicates, audio consent/validation/access.
- **reports-referrals** — consent, references, anonymity, access isolation, admin reason-gated view, referral consent, org isolation, transitions, withdrawal, demo labelling, verification.
- **gateways-assistant** — USSD/SMS/IVR, delivery webhooks, simulator scoping, curated assistant safety.
- **responders** — untrusted applicants, approval gates, session revocation on role change, eligibility, no details before acceptance, concurrent acceptance (exactly one wins: 200/409), status flow, access ends on cancel, no offers without opt-in or location, manual-area matching, suspension.
- **hardening** — regressions A-01 (concurrent SOS → 1 event), A-03, A-04, A-06, A-07, A-17; transaction rollback; cascade/retention; public anonymous reporting with lockout and withdrawal; USSD report → status; call-back de-dup and audited reveal; SMS REPORT; IVR; safety plan; directory filters and confidential sites; system status; org staff isolation.

## End-to-end scenarios (`e2e/scenarios.mjs`)
| | Scenario | Verified |
|---|---|---|
| A | Survivor reporting | register via UI → linked report → visible in My reports → another survivor gets 404 |
| B | Anonymous reporting | public form → code + key → track → wrong key rejected → no public listing |
| C | Referral | search → review screen (only consented fields, "never shared" list) → consent → org sees name but not phone → accept/in progress → survivor sees note → withdraw removes data → other org 404 |
| D | Emergency | triple-tap → countdown → send → location + typed area stored → per-contact statuses (simulated delivered/failed) → cancel stops sharing |
| E | Responder | apply in UI → untrusted (403s) → admin verify/train/approve → go available → survivor SOS with assistance → offer accepted in the portal UI → survivor sees one assigned responder → other survivor 404 |
| F | Feature phone | USSD alert in the simulator (no location stored), SMS REPORT returns ref + PIN, IVR simulated |
| G | Multilingual & accessibility | 4 languages × 7 public pages without raw keys; skip link is first Tab stop; high contrast applied; text at 130 % → 20.8 px root; no horizontal overflow at 360 px on 11 pages |

## Not yet tested
Live telecom/push providers; native Kotlin/Swift (not compiled here); Socket.IO disconnect on revocation (by code review only); real screen readers on devices; translation quality with native speakers; load testing.


Launch-readiness checks (layout scans, keyboard/accessible names, dependency audit, browser scripts) and their results: [`docs/launch/SAFEHER_PILOT_TEST_PLAN.md`](../launch/SAFEHER_PILOT_TEST_PLAN.md).
