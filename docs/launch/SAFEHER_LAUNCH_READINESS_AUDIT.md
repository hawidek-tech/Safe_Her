# SafeHer — launch-readiness audit (2026-12-05)

**Verdict:** SafeHer is **ready for a supervised pilot with fictional scenarios** once the "before a supervised pilot"
items below are done. It is **not ready for real-world public use**: alerts to trusted contacts are simulated, the
directory contains only fictional organisations, emergency-number coverage is unconfirmed outside Addis Ababa, content and
translations are unreviewed, and no independent security assessment has taken place.

Companion documents in this folder:
[feature status](SAFEHER_FEATURE_STATUS.md) · [security findings](SAFEHER_SECURITY_FINDINGS.md) ·
[privacy & safety review](SAFEHER_PRIVACY_AND_SAFETY_REVIEW.md) · [deployment checklist](SAFEHER_PRODUCTION_DEPLOYMENT_CHECKLIST.md) ·
[pilot test plan](SAFEHER_PILOT_TEST_PLAN.md).

## What was inspected
Frontend (React), backend (Express/Prisma/MySQL), database schema, migrations and privileges, authentication and
sessions, role-based access, anonymous/confidential reporting, drafts and duplicate prevention, SOS/SafeWord/contacts/
location, referrals and consent, admin and organisation portals, Quick exit, offline/PWA, emergency numbers, support
directory data, translations (4 languages), layout at 320–1280 px, keyboard access, contrast, dependencies, logging,
backup and key handling. No Git commands were run; no real services, people or organisations were contacted.

## Changes made in this audit (small, targeted)
1. **Quick exit always fully visible on narrow phones** (L1) — header layout fixes; 0 overflow in 408 scanned page views.
2. **Voice-triggered alerts always get ≥ 5 s to cancel** (L2), even if the countdown setting is 0.
3. **Honest basic-phone status** (L3) — no claim that USSD/SMS work; placeholder codes only in demo mode, labelled; unreachable SMS hint removed from the offline SOS dialog.
4. **Emergency-number coverage note** (L4) next to every set of call buttons, 4 languages.
5. Badges and report-step labels wrap instead of overflowing (accessibility).
6. Six launch documents (this folder). Tests added for 2–4; layout checked by scripted browser scans.

## Readiness by area
| Area | Classification |
|---|---|
| Emergency guidance without login, Quick exit, Simple Help, silent signals | READY |
| Anonymous and confidential reporting, drafts, duplicate prevention, tracking | READY |
| Referral consent flow (software) | READY — partners NEEDS EXTERNAL VALIDATION |
| SOS / SafeWord / location (software, honest statuses) | READY — real alert delivery BLOCKED (SMS/push provider) |
| Support directory | NEEDS EXTERNAL VALIDATION (all listings fictional) |
| Emergency numbers | NEEDS EXTERNAL VALIDATION (official confirmation per region) |
| Responder network | NEEDS EXTERNAL VALIDATION (vetting, training, protocol) |
| USSD, SMS keywords, IVR, voice calls, push | BLOCKED (providers, telecom agreements) |
| Claude AI assistant | BLOCKED (key + processing review); curated assistant READY |
| Password reset, email/phone verification, Telebirr, native apps | NOT IMPLEMENTED |
| Awareness & Kids content, translations | NEEDS EXTERNAL VALIDATION (specialists, native speakers) |
| Account deletion policy (Option B) and retention | NEEDS EXTERNAL VALIDATION (Ethiopian data-protection/legal) |
| Security | NEEDS EXTERNAL VALIDATION (independent penetration test) |
| Backup/restore | NOT YET DRILLED (procedure written) |

## Pilot-launch checklist

### 1. Must complete before a supervised pilot
- [ ] Safeguarding lead appointed; pilot protocol, consent forms and stop criteria agreed ([test plan](SAFEHER_PILOT_TEST_PLAN.md)).
- [ ] Pilot runs with `APP_MODE=demo` (DEMO banner) and fictional scenarios only — or, if any real data is involved, all "public launch" security items first.
- [ ] Native-speaker check of **safety-critical strings** only (SOS, countdown, Quick exit, emergency numbers + coverage note, consent, account deletion) in am/om/ti.
- [ ] GBV specialist walkthrough of the survivor journey (P1–P8).
- [ ] Kids section excluded from the pilot unless a child-protection professional has reviewed it.
- [ ] Staff briefed: what is simulated (alerts, USSD/SMS, responders), what is real (reporting, consent, storage).
- [ ] Hosting for the pilot follows sections 1–3 of the [deployment checklist](SAFEHER_PRODUCTION_DEPLOYMENT_CHECKLIST.md) (HTTPS, secure cookies, least-privilege DB user, secrets outside files).
- [ ] Backup + restore drill performed once on the pilot environment.
- [ ] Incident-response contacts and a data-breach procedure written.

### 2. Must complete before public launch
- [ ] **Independent penetration test** and fixes; re-run `npm audit`, plan Prisma/socket.io-client upgrades.
- [ ] Ethiopian **data-protection / legal review**: retention (730 days), account-deletion Option B, consent texts, legal statements on `/learn`, data-processing agreements.
- [ ] **Emergency numbers confirmed** with the Federal Police, Ethiopian Red Cross / regional health bureaus and fire services, with per-region coverage; update the UI and [feature status](SAFEHER_FEATURE_STATUS.md).
- [ ] **Real support directory**: partner agreements, verification visits, verified phone numbers, hours and last-verified dates; remove demo seed.
- [ ] **Live SMS (and/or push) provider** for trusted-contact alerts and contact verification, tested end-to-end on each network; or SOS clearly presented as unavailable.
- [ ] Responder programme: vetting, training, supervision, insurance, operating protocol — or keep responder assistance disabled.
- [ ] Full native-speaker review of all four languages; lessons on `/learn` translated and reviewed.
- [ ] GBV-specialist and child-protection approval of `/learn` and `/kids`.
- [ ] Registration verification (P3) and password reset (P4) once an email/SMS provider exists.
- [ ] Production key management (secret manager, key escrow), encrypted backups, monitoring and on-call.
- [ ] Accessibility testing with screen-reader users (TalkBack, Ethiopic scripts) and low-end devices.
- [ ] User testing with survivors through partner organisations, with safeguarding support.

### 3. Improvements after launch
- Idle session timeout for shared devices (L7).
- Field-encryption key rotation support (L6).
- Shared rate-limit store before running more than one API instance.
- Load languages on demand to reduce the main bundle (~775 kB, 243 kB gzip).
- USSD/SMS/IVR once telecom partnerships exist; Telebirr Mini App only with official approval.
- Background sync for queued reports (currently sent only while SafeHer is open).

## Not claimed
No independent security assessment, legal approval, specialist content approval, accessibility conformance (WCAG),
telecom integration, verified organisation or verified responder exists yet. Automated tests passing does not make the
system safe for survivors on its own.
