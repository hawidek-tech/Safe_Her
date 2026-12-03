# Error tracker

Status: ✅ fixed and tested · 🟡 mitigated / documented · ⛔ blocked by external dependency.
IDs match [`INITIAL_AUDIT.md`](INITIAL_AUDIT.md). A-17…A-19 were found later by end-to-end testing.

## Defects
| ID | Sev | Problem | Root cause | Fix | Files | Proof | Status |
|---|---|---|---|---|---|---|---|
| A-01 | Critical | 5 concurrent SOS presses → 5 events and 5× alerts | check-then-insert without a lock | `SELECT … FOR UPDATE` on the user row inside a transaction; duplicate presses return the existing event | `backend/src/services/emergency.service.ts` | `hardening.test.ts` › A-01 (1 event, 1 alert) | ✅ |
| A-02 | High | Event, location and consent written in separate statements | no transaction | single `prisma.$transaction` for event + location + consent | same | covered by A-01 + emergency tests | ✅ |
| A-03 | High | Contact verification code brute-forceable | no attempt counter | `verificationAttempts`; code invalidated after 5 wrong tries | `contacts.service.ts`, migration `…responders_safety_directory` | `hardening.test.ts` › A-03 | ✅ |
| A-04 | High | Anonymous report re-linkable to the account via a consent row with the same timestamp | per-user consent written for anonymous submissions | no per-user consent row for anonymous reports; consent version stored on the report | `reports.service.ts` | `hardening.test.ts` › A-04 | ✅ |
| A-05 | High | Socket.IO connections survived logout, deactivation, password change and role change | session only checked at handshake | sockets join a `session:` room; revocation disconnects them | `realtime/socket.ts`, `auth.service.ts`, `admin.service.ts`, `responder.service.ts` | code review (Socket.IO disconnect not unit-tested) | 🟡 |
| A-06 | Medium | Emergency events not audited; naive audit would expose survivor emails to admins | no design | audit rows with `actorId = null` for survivor actions (activate, cancel, resolve, location stop, referral create/withdraw) | `emergency.service.ts`, `referrals.service.ts` | `hardening.test.ts` › A-06 | ✅ |
| A-07 | Medium | Admin lists capped at 200, no pagination | missing | `page`/`pageSize` (max 100) + `total` on users, reports, referrals, emergencies, responders, callbacks; UI pager | `admin.service.ts`, `routes/index.ts`, `AdminPages.tsx` | `hardening.test.ts` › A-07 | ✅ |
| A-08 | Medium | Demo credentials shown in production | no mode distinction | `APP_MODE`; login shows demo accounts only in demo mode | `config/env.ts`, `Auth.tsx`, `SystemContext.tsx` | e2e + `/api/system/status` test | ✅ |
| A-09 | Medium | SOS hold callback referenced itself during initialisation | recursive `useCallback` | animation step held in a ref | `SOSButton.tsx` | frontend tests + lint (warning gone) | ✅ |
| A-10 | Low | React Compiler lint warnings (ref reads in render, setState in effects, react-hook-form compatibility) | hook style | left as-is: behaviour verified, no runtime errors in e2e | several | 26 warnings, 0 errors | 🟡 |
| A-11 | Low | Root `.gitignore` missing; Vite boilerplate README | missing files | added `.gitignore`; replaced `frontend/README.md` | root, `frontend/` | — | ✅ |
| A-12 | Low | Safety texts duplicated in a frontend component | shortcut | kept as offline-bundled copies (must work without the API); noted for maintainers | `PublicTools.tsx` | — | 🟡 |
| A-13 | Medium | Kotlin reference: `check()` shadowed stdlib; tight restart loop; missing helpers | never compiled | renamed, capped backoff, helpers documented | `mobile/android/…/VoiceTriggerService.kt`, `mobile/README.md` | not compilable here | 🟡 |
| A-14 | Low | iOS intent opens Safari | no wrapper yet | documented | `mobile/README.md` | — | 🟡 |
| A-15 | Medium | No startup readiness report | missing | startup checks: DB connectivity (fatal), mode and every integration's status (non-fatal) | `server.ts` | observed in server log | ✅ |
| A-16 | Low | In-memory rate-limit store | single-instance design | documented; use Redis store for >1 instance | `docs/deployment/DEPLOYMENT.md` | — | 🟡 |
| A-17 | **High** | General limiter keyed by IP (300/min) could block SOS for users behind carrier-grade NAT — found when e2e traffic from one IP hit 429 | IP-only key, SOS not exempt | key by session when signed in; `POST /emergencies`, gateways and health skip the general limiter (SOS keeps its own per-user cap) | `middleware/security.ts` | `hardening.test.ts` › A-17; e2e G passes | ✅ |
| A-18 | **High** | Survivor-typed area disappeared from what contacts/responders see, because continuous GPS updates did not repeat it — found by e2e D | location watch posted coordinates only | every update carries the area label | `contexts/EmergencyContext.tsx` | e2e D (`area stored`) | ✅ |
| A-19 | Medium | Mobile header overflow and duplicated "(optional)" labels | layout/strings | `whitespace-nowrap`, nav trimmed; strings fixed | `PublicLayout.tsx`, i18n | e2e G (no overflow at 360 px), screenshots | ✅ |

## Gaps
| ID | Gap | Delivered | Status |
|---|---|---|---|
| G-01 | Verified responder network | Roles `RESPONDER_APPLICANT`/`VERIFIED_VOLUNTEER`/`SUPPORT_WORKER`; application; admin verify-identity → training → approve; expiry/renew; suspend/revoke (sessions revoked); availability with approximate base; matching by distance/area + language; max N offers; race-safe single acceptance; access ends when the alert closes; responder portal; admin queue | ✅ (dispatch simulated in demo) |
| G-02 | Public anonymous reporting | `/report`, `/report/track` (code + key), lockout after 5 failures, withdrawal | ✅ |
| G-03 | Demo vs production | `APP_MODE`, DEMO banner, simulator refused in production, startup warnings | ✅ |
| G-04 | Directory fields and filters | GBV category, city & language filters, accessibility, hours-verified flag, last-verified date, coordinates hidden for confidential sites | ✅ |
| G-05 | Nearby Help Finder | list + schematic map; distances computed **on the device** | ✅ |
| G-06 | Safety plan, digital GBV safety | encrypted private plan; 9 digital-safety topics | ✅ |
| G-07 | Feature phone | USSD: help, call-back, support, anonymous report (numeric ref + PIN), status, safety info; SMS: HELP/CALLBACK/REPORT/STATUS/INFO/SERVICES/SAFE/CANCEL + configurable keywords; IVR state machine + simulator; admin call-back queue | ✅ simulated · ⛔ live telecom |
| G-08 | Location sources | GPS, network, manual area; `isApproximate`; TELECOM source reserved for provider data | ✅ (telecom ⛔) |
| G-09 | SafeWord | renamed, test mode, safeguards & visibility limits explained | ✅ within browser limits |
| G-10 | Org staff view, admin health & responder verification | done | ✅ |
| G-11 | GBV-focused redesign | plum/rose/cream palette, teal success, red reserved for SOS, new landing | ✅ |
| G-12 | Required docs | all listed documents written | ✅ |
