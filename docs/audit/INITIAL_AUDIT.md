# Initial audit — 2026-12-03

Branch: `feature/gbv-redesign-responders` (created from `main` @ `2f343b7`; `main` is the recovery point).

## Baseline commands (before any change)
| Check | Result |
|---|---|
| `prisma validate` | ✅ valid |
| `prisma migrate status` (dev DB) | ✅ 1 migration, up to date |
| Backend `tsc --noEmit` | ✅ 0 errors |
| Backend `npm run build` | ✅ `dist/src/server.js` produced |
| Backend tests | ✅ 41/41 |
| Frontend `tsc -b` | ✅ 0 errors |
| Frontend tests | ✅ 16/16 |
| Frontend `oxlint` | ⚠️ 15 warnings, 0 errors |
| Secrets in git | ✅ none (`backend/.env` untracked; only `.env.example` placeholders) |

Passing tests did not mean the system was correct. Targeted probes found the defects below.

## Probes run
| Probe | Observed | Expected |
|---|---|---|
| 5 concurrent `POST /api/emergencies` for one user | **5 events created** (5× alerts to every contact) | 1 event |
| 20 wrong contact-verification codes | **20/20 checked, no lockout** | lockout after a few attempts |

## Findings
Severity: **Critical** = safety/privacy/emergency failure · **High** = core feature/security · **Medium** = secondary feature/UX · **Low** = maintainability/docs.

### Defects in existing code
| ID | Sev | Area | Finding | Root cause |
|---|---|---|---|---|
| A-01 | Critical | SOS | Concurrent activations create duplicate events and duplicate alerts | Check-then-insert without a lock or transaction (`emergency.service.ts`) |
| A-02 | High | SOS | Event creation, location and consent are written in separate statements; a failure midway leaves partial data | No transaction |
| A-03 | High | Security | Contact verification code is brute-forceable | No attempt counter or lockout |
| A-04 | High | Privacy | An anonymous report creates a consent row tied to the user at the same timestamp, so the report can be re-linked to the account by timing | Consent recorded per user for anonymous submissions |
| A-05 | High | Security | Socket.IO connections survive logout, deactivation and password change, so a revoked session keeps receiving realtime events | Session checked only at handshake |
| A-06 | Medium | Privacy | Emergency events are not audited; adding naive audit rows would expose survivor emails in the admin audit viewer | No audit design for survivor actions |
| A-07 | Medium | API | Admin lists are capped at `take: 200` with no pagination | Missing pagination |
| A-08 | Medium | UX/Security | Demo credentials are always shown on the login page, even in production | No demo/production mode |
| A-09 | Medium | Frontend | SOS hold animation callback references itself during initialisation (lint `immutability`) | Recursive `useCallback` |
| A-10 | Low | Frontend | Ref reads during render (`useAsync`, `useRealtime`, `useVoiceTrigger`); setState-in-effect patterns | Hook implementation style |
| A-11 | Low | Config | Root `.gitignore` missing; `frontend/README.md` is Vite boilerplate | Missing files |
| A-12 | Low | Frontend | Safety texts duplicated in `PublicTools.tsx` constants instead of i18n | Shortcut |
| A-13 | Medium | Mobile | `VoiceTriggerService.kt` names a member `check()` (shadows Kotlin stdlib) and restarts the recogniser in a tight loop on errors; referenced helpers (`ApiClient`, `SosDispatcher`, `NotificationHelper`) don't exist | Reference code never compiled |
| A-14 | Low | Mobile | iOS intent opens the web URL in Safari rather than an app view | Wrapper not yet built; undocumented |
| A-15 | Medium | Ops | No startup readiness report (DB connectivity, integration modes) | Missing |
| A-16 | Low | Ops | Rate limiting uses an in-memory store (single instance only) | Documented limitation |

### Gaps against the new requirements
| ID | Sev | Gap |
|---|---|---|
| G-01 | High | No **verified responder network** (roles, application, verification, availability, matching, assignment, portal) |
| G-02 | High | No **public anonymous reporting** without an account (Scenario B) |
| G-03 | High | No **demo vs production mode**; no DEMO label |
| G-04 | Medium | Directory lacks GBV-organisation category, city/language filters, accessibility info, last-verification date, coordinates |
| G-05 | Medium | No **Nearby Help Finder** (distance, list and map views) |
| G-06 | Medium | No **safety plan** or **digital GBV safety** guidance |
| G-07 | Medium | Feature phone: USSD lacks callback request, basic report and status check; no **IVR** interface or simulator; SMS keywords not configurable |
| G-08 | Medium | Location lacks manual-area and telecom-approximate sources |
| G-09 | Medium | Voice trigger lacks the **SafeWord** branding, test mode and safeguards described in the brief |
| G-10 | Medium | Organisation portal lacks staff view; admin lacks system-health and responder verification |
| G-11 | Medium | Visual identity does not follow the requested plum/rose GBV palette |
| G-12 | Low | Required docs missing: deployment, integration status, platform limitations, security review, privacy model, threat model |

Each item is tracked to resolution in [`ERROR_TRACKER.md`](ERROR_TRACKER.md).
