# Security & privacy design

## Survivor-safety rules enforced in code
| Rule | Where |
|---|---|
| Reports never auto-shared; referral attaches a report only if the survivor selects it | `reports.service.ts`, `referrals.service.ts` (test: *never attaches a report automatically*) |
| Location only with per-alert opt-in, to contacts allowed to receive it, via an expiring hashed token, revoked on cancel/resolve | `emergency.service.ts` |
| No automatic contact with police/organisations | SOS only notifies the survivor’s own contacts |
| Audio needs separate consent; never auto-starts; owner-only; auto-deleted | `audio.service.ts`, `Emergency.tsx` |
| Neutral notification text (no GBV wording on lock screens / SMS previews) | `alertMessages.ts`, push adapter, verification SMS |
| “Delivered” only from receipts | `notification.service.ts` |
| Demo organisations can never be marked verified and are always labelled | `organizations.service.ts`, `VerificationBadge` |
| Quick Exit (button + Esc×2) with explicit note that history isn’t erased | `brand.tsx`, `misc.ts` |

## Application security
- Passwords: bcrypt (12 rounds); uniform login error + timing equaliser to avoid account enumeration.
- Sessions: JWT (HS256) in an `httpOnly`, `SameSite=Strict`, `Secure` (prod) cookie, bound to a `Session` row → logout, password change and deactivation revoke immediately.
- CSRF: double-submit token on every state-changing request + SameSite=Strict.
- Authorisation: role middleware + permission strings on admin routes + ownership checks in every service query (`where: { id, userId }`), so IDs from other users return 404.
- Input validation: Zod on body/query/params; Prisma parameterises all SQL; React escapes output; no `dangerouslySetInnerHTML`.
- Headers: Helmet (strict CSP on the API, `no-referrer`, frame-ancestors none); `Cache-Control: no-store` on API responses.
- Rate limits: general, auth, SOS, gateway and assistant limiters.
- Uploads: memory-only multer, size cap, MIME allow-list **and** magic-byte check, encrypted at rest with random keys as filenames.
- Gateways: shared-secret header compared in constant time.
- Logging: method/path/status only — no bodies, query strings or IPs. Audit IPs are keyed hashes.

## Data protection
- Field-level AES-256-GCM: phone numbers, contact names/phones, report descriptions, referral messages/shared fields, coordinates, voice phrase; audio files.
- Keyed HMAC lookups (`phoneHash`) let SMS/USSD find a user without storing numbers in clear.
- Minimisation: only email + display name required; anonymous reports unlinked from the account (consent row stores no subject id).
- Retention: audio 30 days, reports 2 years, location links ≤ 12 h, expired sessions purged hourly. Account deletion removes personal data and encrypted files.
- Admin analytics: aggregate only; regional counts < 5 suppressed; emergency monitoring uses pseudonymous IDs; viewing report text requires `reports:read_sensitive` + a reason, both audited.

## Before production
Penetration test, DPIA / legal review under Ethiopian data-protection law, key management (KMS/HSM and rotation),
shared rate-limit store, backups with encryption, incident-response plan, and GBV-sector review of all content.
