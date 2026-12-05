# Security, privacy & readiness audit — 2026-12-05

Scope: the code in this repository (backend, frontend, database schema, deployment docs) after the offline-drafts work.
Method: code review of every route, middleware, service that touches survivor data, and the frontend storage/offline code;
each suspected issue was confirmed with an automated test that **failed before the fix** and passes after it.
All test data is fictional. No real messages, calls or organisations were contacted.

Passing tests do not prove the system is secure. This audit did not include a penetration test, a dependency CVE scan
against a live advisory feed, or device testing with screen readers.

## Checklist (actual implementation)
| Area | What was checked | Result |
|---|---|---|
| Passwords | bcrypt cost 12; ≥10 chars with letters + digit; timing-equalised login | OK |
| Sessions | HS256 JWT bound to a DB session row (revocable); httpOnly + SameSite=Strict cookie; 8 h TTL; revoked on logout, password change (other devices), deactivation; sockets disconnected | OK |
| CSRF | double-submit token on all non-GET `/api` except gateways (shared-key auth) | OK |
| Rate limiting | general, auth, SOS, gateway, assistant limiters | **F1 fixed** |
| Account enumeration | login: same message + timing; **registration reveals existing email/phone** | P3 (needs approval) |
| Password reset | not implemented | P4 (needs provider) |
| RBAC / IDOR | every survivor query scoped by `userId`; org by `organizationId`; responders only while assigned; admin by permission; sensitive report view needs a reason and is audited | OK (matrix test added) |
| Mass assignment | zod strips unknown keys; services pick fields explicitly | OK (test added) |
| SQL injection | Prisma only; 4 raw queries, all tagged templates (parameterised) | OK (test added) |
| XSS | React escaping; no `dangerouslySetInnerHTML`/`innerHTML`; API CSP `default-src 'none'` | OK; frontend CSP is a deployment item (F9) |
| Errors | generic 500 message, no stack/SQL in responses | OK; **F6, F7 fixed** |
| Logs | no bodies/queries/IPs | **F4 fixed** (location-link token was logged) |
| Anonymous reports | not linked to user, no per-user consent row, access key hashed, lookup lockout after 5 failures | OK |
| Consent (referrals) | preview vs. what the organisation receives | **F2 fixed** |
| Admin view of reports | metadata-only list | **F5 fixed** (free-text region listed per report) |
| Encryption at rest | AES-256-GCM on selected fields only (verified in `schema.prisma`): report description; user, contact and call-back phone numbers; contact names; SafeWord phrase; location coordinates and area labels; referral shared name/phone/message and organisation notes; responder qualifications and base location; safety plan; audio files on disk. Other columns (category, status, region, timestamps, display names, emails) are **not** encrypted; the database as a whole is not encrypted by the app. | As designed; documented |
| Offline drafts | IndexedDB, AES-GCM, non-extractable key, owner-scoped, 7-day expiry, explicit Submit, idempotent retries | **F3 fixed**, **F10 fixed** |
| Duplicate prevention | database receipts (`SubmissionReceipt`), 24 h | **P1 implemented** |
| SOS | single active alert (row lock), per-contact statuses from provider receipts only, location opt-in per alert with expiring link, cancel/resolve | OK (existing tests) |
| Emergency numbers | 991 police, 907 ambulance, 939 fire used consistently | Corroborated by UK FCDO, Australian Smartraveller, Czech MFA, ITU; FCDO describes 907 as the **Addis Ababa** ambulance — coverage elsewhere unverified |
| Service worker | never caches `/api` or `/socket.io`; navigations cache only the app shell | OK |
| Browser storage | localStorage: language, preferences, public directory copy, kids age range + finished game ids; sessionStorage cleared on Quick Exit/logout; IndexedDB: encrypted drafts | OK |
| Quick Exit | `location.replace` to a neutral site, clears sessionStorage, stops speech; UI states it does not delete history | Honest; browser history still shows SafeHer URLs (documented) |
| Database | FKs present; reports `SET NULL` on account deletion | **P2** (deletion wording vs. behaviour) |
| DB privileges (local dev) | app user has `ALL` on schema and global `CREATE, DROP` | Production must use a least-privilege user (see recommendations) |
| Secrets | `.env` git-ignored; `.env.example` values empty; no secrets in tracked files | OK |

## Confirmed findings and fixes (Level 1 — implemented)
| ID | Severity | Problem | Why it matters to survivors | Fix | Proof |
|---|---|---|---|---|---|
| F1 | **High** | Rate-limit key trusted any `sh_session` cookie value without checking it. A random cookie per request gave a fresh bucket, bypassing every limiter (login brute force, access-key/PIN guessing on anonymous reports, registration probing). | Attackers could guess passwords or anonymous-report keys at unlimited speed. | Only a correctly signed session earns a session bucket; auth/guessing endpoints are always limited per IP. | `security-audit.test.ts` › F1 (failed before: two forged cookies → two buckets) |
| F2 | **High** | Referral consent preview showed "reference · category" for an attached report, but the organisation received the **full description, region and incident period**; "location" was listed as *never shared* while a typed region was. | Consent was not fully informed: a survivor could share her written account without being told. | Preview returns and displays every shared field; "never shared" now says "GPS or live location". Test asserts the org receives exactly what was previewed. | › F2 |
| F3 | Medium | The offline draft's idempotency key was stored in clear next to the ciphertext. With a copy of the browser's storage files, someone could replay it (24 h) and receive the anonymous report's code and one-time access key — enough to withdraw (delete) the report. | Undermined the "encrypted on the device" promise for queued reports. | Key moved inside the AES-GCM ciphertext; old-format drafts still readable and re-encrypted on next write. | `drafts.test.tsx` › F3 |
| F4 | Medium | `GET /api/track/<token>` (live-location link) was written to access logs, and to error logs. | Anyone with log access could open a survivor's live location while the link was valid. | `redactPath()` used by the access log and the error log. Proxy-log guidance added. | › F4/F7 |
| F5 | Medium | Admin report list returned each report's free-text region (up to 60 typed characters) next to its date and category, though survivors are told region is "used only for anonymous statistics". | Region + date + category can identify someone in a small community. | Removed from the list (still in the reason-gated, audited view and in suppressed regional counts). Admin column removed. | › F5 |
| F6 | Low | Bodies over 100 kB returned 500 and produced a server error log. | Noise in logs; misleading error. | 413 `PAYLOAD_TOO_LARGE`. | › F6 |
| F7 | Low | Prisma error messages (which can embed query arguments) were logged verbatim. | Could put survivor-entered plaintext fields in logs. | Database errors log only their code. | code review + › F4/F7 |
| F8 | Low | Production could start with non-Secure cookies or http origins without any warning. | Session cookies over plain HTTP. | Startup warnings (behaviour unchanged). | startup log |
| F9 | Low (docs) | Deployment proxy example had no frontend security headers. | No CSP/HSTS/clickjacking protection for the SPA. | HSTS, CSP, nosniff, Referrer-Policy, Permissions-Policy added to the example. | docs |
| F10 | Low | Deleting an account left that account's encrypted draft in the browser. | Residual data on a shared device. | Draft deleted during account deletion. | code review |

## Proposals that need approval (Level 2 — NOT implemented)
| ID | Proposal | Risk / why approval is needed |
|---|---|---|
| P1 | **Persistent idempotency receipts**: new table `SubmissionReceipt(keyHash CHAR(64) PK, scope, responseEnc TEXT, expiresAt, createdAt)`, written in the same transaction as the report; hourly purge of expired rows. | Additive migration, no change to existing rows. Stores an encrypted copy of a one-time access key for 24 h (decryptable only with the client's key). Removes the restart / multi-instance duplicate window. |
| P2 | **Account deletion must match its promise.** Today linked reports are detached but keep their encrypted description, region and incident period, which admins can still open; the UI says they are "kept only as anonymous statistics". Option A: on deletion, clear `descriptionEnc`, `region`, `incidentPeriod` of the user's linked reports (keep category/status/date for statistics). Option B: keep behaviour, correct the wording in 4 languages. | Option A changes how survivor data is handled at deletion (and should not be applied retroactively without a separate decision). |
| P3 | Registration reveals whether an email/phone is already registered (an abuser could check whether someone uses SafeHer). Fix needs an email/SMS verification flow ("check your inbox") so responses are identical. | Requires a provider and an auth-flow change. Mitigated today only by the per-IP auth limiter (now un-bypassable). |
| P4 | Password reset (none exists; users who forget a password lose access). | Requires email/SMS provider and a secure token flow. |

## External requirements (Level 3)
Live SMS/USSD/IVR/push/voice providers and Ethiopian telecom agreements; real organisation and responder vetting;
data-protection impact assessment and legal review; production key management (KMS) and backup encryption;
a penetration test; native-speaker, GBV-specialist, child-protection and legal review of content.

## Follow-up decisions (2026-12-05, approved by the project owner)
| ID | Decision | Implemented |
|---|---|---|
| P1 | Persistent receipts | Migration `20261205111102_submission_receipts` (one `CREATE TABLE`, no FKs, no change to existing data). Claim + report + encrypted response in one transaction; concurrent claims serialised by the primary key; expired receipts never replayed and purged hourly. Tests: restart (fresh module graph), two instances × 6 concurrent requests, ciphertext-only storage, expiry/purge, rollback, no secrets in logs. |
| P2 | **Option B** — keep reports on account deletion; correct the wording | Deletion text, landing and privacy-page statements and the region hint corrected in 4 languages; retention explanation shown before confirmation with a required acknowledgement; tests pin the policy (content and audit history kept). Needs Ethiopian data-protection/legal review. |
| P3, P4 | Deferred until email/SMS providers exist | Not implemented (no simulated verification or reset added). |
