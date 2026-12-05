# SafeHer — security findings register (launch-readiness audit, 2026-12-05)

This register consolidates every security and safety finding to date. Findings F1–F10 and decisions P1–P4 are
described in detail in [`docs/audit/SECURITY_AUDIT_2026-12-05.md`](../audit/SECURITY_AUDIT_2026-12-05.md); earlier
defects A-01…A-19 in [`docs/audit/ERROR_TRACKER.md`](../audit/ERROR_TRACKER.md).

**Not claimed:** SafeHer has **not** been penetration-tested or certified by an independent professional. The results
below come from code review and automated tests by the development team, using fictional data only.

Severity: Critical = can directly endanger a survivor or expose report content; High = serious privacy/security
weakness; Medium = meaningful weakness or safety-UX defect; Low = minor; Info = documented design limitation.

## New findings in this audit (L-series)
| ID | Severity | Component | Evidence | Fixed? | How tested | Remaining risk |
|---|---|---|---|---|---|---|
| L1 | **Medium** | Header / Quick exit (signed-in and public layouts) | Layout scan of 288 public + 120 signed-in page views: 73 + 30 overflowed. At 320 px in Afaan Oromoo the **Quick exit button was partly pushed off-screen** in the dashboard header; public header overflowed in all 4 languages at 320 px and in Oromo at 375 px and 1280 px. | **Yes** | Wordmark/compact logo hidden below 360 px; Quick exit label may wrap on narrow screens; desktop nav links may wrap; badges wrap only when needed; report step labels break long words. Re-scan: **0 / 288 public, 0 / 120 signed-in** overflows; screenshots reviewed. | Other device/zoom combinations not covered by the scan. |
| L2 | **Medium** | SafeWord → SOS countdown (`EmergencyContext`) | `cancelWindowSeconds` can be 0 (Settings offers 0 s). A voice match then sent the alert immediately. With one-word SafeWords allowed, a misheard word could alert contacts with no chance to cancel; the UI promised "the normal cancel countdown". | **Yes** | Voice-triggered alerts always get ≥ 5 s; button triggers keep the user's setting (0 allowed). Unit tests `safeword.test.tsx` › voice trigger cancel countdown. | Speech recognition can still mishear; countdown is the safeguard. |
| L3 | **Medium** (honesty) | Landing page, offline SOS dialog | Landing showed "SafeHer **works** by USSD, SMS and voice call", "Basic phones can use SMS and USSD (pilot)" and a dialable placeholder `*000#`; the offline SOS dialog showed "SMS: HELP → SafeHer (pilot)" (English only, no number exists). A survivor could try a channel that reaches nobody. | **Yes** | Wording corrected in 4 languages ("being prepared … does not work on real phones yet"); codes shown only in demo mode with "Demo simulator only" label; SMS hint removed. Tests `help.test.tsx` › launch audit. | Wording needs native-speaker review. |
| L4 | Low | Emergency numbers | 907 is documented (UK FCDO) as the **Addis Ababa** ambulance; UI implied national availability; landing, SOS page and offline dialog showed call buttons with no coverage note. | **Yes** | Coverage note (991 listed nationally; 907 confirmed for Addis Ababa only; 939 and other regions unconfirmed) next to every call-button group, 4 languages. Test checks the landing note. | Official confirmation still required (see feature status). |
| L5 | Low | Dependencies | `npm audit`: backend 4 high (deepmerge-ts, effect via the **prisma CLI**), frontend 3 high (`ws` via socket.io-client). | No (not reachable) | Runtime never imports the Prisma CLI; `ws` is mapped to the browser's native WebSocket — **0** occurrences in the production bundle. Fixes require major upgrades (Prisma 7; socket.io-client). | Re-run `npm audit` before launch; schedule upgrades with regression testing. |
| L6 | Info | Field encryption keys | One `DATA_ENCRYPTION_KEY`, ciphertext tagged `v1` but no key id; `HASH_PEPPER` also static. | No (Level 2) | Code review (`utils/crypto.ts`). | Key rotation needs a planned re-encryption migration; losing the key makes encrypted fields unrecoverable. |
| L7 | Low | Sessions | Absolute 8 h session; no idle timeout; revocation on logout/password change works. | No | Existing auth tests. | On a shared device, an unattended signed-in session stays valid up to 8 h. Consider an idle timeout. |
| L8 | Info | Accessibility | Contrast of 16 theme text/background pairs: 15 ≥ 4.5:1; `ink-faint` on `sand` 4.19:1 occurs only as an icon-button hover (non-text ≥ 3:1 passes). Keyboard: skip link first, Quick exit reachable (Tab 3 mobile / 9 desktop) with a 3 px focus ring; all controls named in 4 languages × 12 pages. | n/a | Scripted checks. | No screen-reader user testing; not a WCAG conformance audit. |

## Open findings from earlier audits
| ID | Severity | Component | Status | Remaining risk / next step |
|---|---|---|---|---|
| P3 | Medium | Registration | **Open** (deferred by owner) | Registration reveals whether an email/phone already has an account — an abuser could check whether someone uses SafeHer. Needs email/SMS verification flow. |
| P4 | Low | Password reset | **Not implemented** (deferred) | Users who forget a password lose access; do not add a fake reset. |
| PW | Medium (accepted) | Password policy | Owner decision: minimum 6 characters (letters + number) | Weaker than before; per-IP auth rate limit (now un-bypassable, F1) is the main brute-force control. Consider breached-password checks later. |
| SW | Low (accepted) | SafeWord | Owner decision: one word allowed | Mitigated by whole-word matching for one-word phrases and the ≥ 5 s voice cancel countdown (L2). |
| A-16 | Low | Rate limiting | In-memory store | Fine for one instance; needs a shared store (e.g. Redis) before scaling out. |
| DB | Medium (deployment) | Database privileges | Local dev user has `ALL` + global `CREATE, DROP` | Production must use a least-privilege runtime user and a separate migration user (see deployment checklist). |
| PT | High (process) | Whole system | **No independent penetration test** | Required before public launch. |

## Fixed and verified earlier (summary)
F1 rate-limit bypass (High) · F2 incomplete referral consent preview (High) · F3 plaintext idempotency key on device (Medium) ·
F4 location-link token in logs (Medium) · F5 per-report region in admin list (Medium) · F6 oversized body → 500 (Low) ·
F7 Prisma messages in logs (Low) · F8 unsafe production settings not flagged (Low) · F9 missing frontend security headers in
deployment guide (Low, docs) · F10 draft left after account deletion (Low) · P1 persistent duplicate-prevention receipts ·
P2 account-deletion disclosure corrected (Option B). All have regression tests; see the audit document.
